# Panel `/admin`: usuarios, roles y permisos

El panel tiene varios usuarios. Cada uno tiene un **rol** (dueño o vendedor) y cada rol tiene una lista de **permisos**. La API revisa el permiso en cada ruta del panel; el panel solo oculta lo que el rol no puede hacer (la seguridad real está en la API).

## Menú y encabezado

- **Izquierda:** todas las secciones que el rol permite, agrupadas en Ventas, Catálogo, Tienda y Administración (arriba, Inicio y Estadísticas, que se abre en cinco páginas), con el número de pedidos y solicitudes por atender. Código: `apps/web/src/admin/panel/MenuPanel.tsx`; una sección nueva se agrega en `GRUPOS`.
- **Arriba:** el mismo encabezado de la tienda (`Navbar`), sin carro ni botón de modo claro. A la derecha, "Mi cuenta", "Ver sitio" y "Salir"; entre 1024 y 1279 px quedan solo sus íconos.
- **Celular y tablet:** el menú se abre con el botón "Panel" del encabezado; la hamburguesa abre los enlaces de la tienda. En celular (menos de 640 px), "Mi cuenta", "Ver sitio" y "Salir" van al pie de ese menú.

## Roles y permisos

La lista está en un solo lugar: [`packages/shared/src/permisos.ts`](../packages/shared/src/permisos.ts) (`PERMISOS_POR_ROL`). La usan la API y el panel.

| Permiso | Qué deja hacer | Dueño | Vendedor |
|---|---|:-:|:-:|
| `catalogo.ver` | Ver productos, motos, precios, stock, historial de inventario y stock bajo | ✅ | ✅ |
| `catalogo.editar` | Crear, editar, ocultar y borrar productos y motos (precios, ofertas, fotos, ficha y stock) y editar categorías | ✅ | — |
| `fotos.limpiar` | Ver las fotos subidas que nada usa y borrarlas definitivamente (4.7) | ✅ | — |
| `sitio.editar` | Editar el contenido del sitio (textos, contacto, despacho, venta en línea, legales) | ✅ | — |
| `pedidos.ver` | Ver los pedidos | ✅ | ✅ |
| `pedidos.gestionar` | Preparar, despachar con seguimiento, marcar como entregado, anotar pedidos y registrar su boleta o factura | ✅ | ✅ |
| `pedidos.cotizar` | Cotizar el despacho de los pedidos por cotizar (costo, forma de envío y nota) y copiar el enlace de pago | ✅ | ✅ |
| `pedidos.anular` | Anular pedidos (devuelve el stock; si estaba pagado, con su nota de crédito; el pago se devuelve en Mercado Pago), registrar esa devolución y ver los montos del resumen | ✅ | — |
| `solicitudes.gestionar` | Ver y atender las solicitudes de los formularios y las conversaciones del asistente, y marcar las preguntas que el asistente no supo responder | ✅ | ✅ |
| `solicitudes.borrar` | Borrar definitivamente una solicitud de los formularios (spam o a pedido de la persona) | ✅ | — |
| `testimonios.gestionar` | Revisar los testimonios que dejan los clientes: aprobarlos para la portada, rechazarlos o borrarlos (4.10) | ✅ | — |
| `inventario.movimientos` | Registrar entradas, mermas y ajustes de inventario | ✅ | — |
| `inventario.sincronizar` | Ver y lanzar la sincronización con el sistema de inventario del local (ver `docs/INVENTARIO-EXTERNO.md`) | ✅ | — |
| `usuarios.gestionar` | Crear usuarios, cambiar su rol y desactivarlos | ✅ | — |
| `auditoria.ver` | Ver el registro de cambios | ✅ | — |
| `estadisticas.ver` | Ver las estadísticas de la tienda y descargarlas a Excel (los montos, solo el dueño). Ver [`ESTADISTICAS.md`](ESTADISTICAS.md) | ✅ | ✅ |
| `clientes.ver` | Ver la lista de clientes con sus datos de contacto y sus compras, y descargarla a Excel | ✅ | — |
| `clientes.datos` | Entregar a una persona los datos que la tienda guarda de ella, y borrarlos o anonimizarlos cuando lo pide | ✅ | — |
| `asistente.configurar` | Encender o apagar el asistente de la tienda, editar sus preguntas frecuentes, sinónimos, puntaje y aviso de privacidad, convertir las preguntas sin respuesta, probarlo y borrar conversaciones (ver `docs/CHATBOT.md`) | ✅ | — |

Todos los usuarios, con cualquier rol, pueden cambiar su propia clave en **Mi cuenta**.

**Decisiones del dueño (19-dic-2026):**
- Anular un pedido queda solo para el dueño: devuelve el stock y suele implicar devolver dinero.
- Los movimientos de inventario (entradas, mermas y ajustes) van detrás de su propio permiso, apagado para el vendedor por ahora.
- Configurar el asistente (5.5) queda solo para el dueño (`asistente.configurar`). El vendedor ve las conversaciones y las preguntas sin respuesta y las marca, pero no cambia lo que responde el asistente.

### Cambiar un permiso

Se edita solo `PERMISOS_POR_ROL` en `packages/shared/src/permisos.ts`. Las rutas piden un permiso (`exigirPermiso('pedidos.anular')`), nunca un rol, así que no hay que tocar ninguna ruta. Las pruebas (`apps/api/tests/permisos.test.ts`) recorren todas las rutas del panel con el dueño, el vendedor y sin sesión: cada fila de la tabla dice qué responde a quien tiene el permiso (200 en las lecturas; 400, 404 o 409 en las escrituras, que van con datos de algo que no existe para no cambiar nada), el vendedor recibe eso o 403 según `PERMISOS_POR_ROL` y sin sesión todas responden 401; si cambias la lista, revisa la prueba "el vendedor ve pedidos y los gestiona" que fija los permisos del vendedor.

### Agregar una ruta al panel

1. Ponle su permiso: `r.get('/algo', exigirPermiso('catalogo.ver'), …)`. Si el permiso depende de lo que llega (como anular dentro del mismo `PATCH` de pedidos), suma `exigirPermisoSi('permiso', (req) => …)`.
2. Agrégala a la tabla `TABLA` de `apps/api/tests/permisos.test.ts`, con lo que responde a quien tiene el permiso (`ok`). La prueba falla si hay una ruta montada sin permiso o que no está en la tabla.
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
- `GET /v1/admin/pedidos?devolucion=pendiente` y `?documento=pendiente` (`pedidos.ver`): la lista filtrada (reemplazan el filtro por estado). La respuesta trae además `devolucionesPendientes` y `documentosPendientes` (conteos).
- `POST /v1/admin/pedidos/:numero/devolucion` (`pedidos.anular`): `{ "monto": 34000, "fecha": "2026-12-20", "nota"?: "…" }`. Ver "Devolución pendiente".

**Devolución pendiente (decisión del dueño, 20-dic-2026).** Al anular un pedido **pagado** (con nota de
crédito si ya tenía boleta o factura; directo si no), el pedido queda con la etiqueta **Devolución
pendiente** en la lista, en el detalle y en el resumen, hasta que el dueño registra que devolvió el dinero
en Mercado Pago. El panel no devuelve dinero: la devolución se hace en Mercado Pago y aquí solo se anota.
En el detalle del pedido, el bloque "Devolución del dinero" (`pedidos.anular`, solo el dueño) pide el monto
(por defecto el total pagado; puede ser menor si fue parcial), la fecha (por defecto hoy, hora de Chile) y
una nota opcional (por ejemplo el número de la operación). Se guarda quién la registró y cuándo, deja una
línea en el historial del pedido y en el registro de cambios (`pedido.devolucion`), y no se puede cambiar
después. La API responde 409 si el pedido no está pagado y anulado, si ya tiene devolución o si el monto
supera el total pagado; si dos personas la registran a la vez, solo una queda guardada. El vendedor ve la
etiqueta, pero no el formulario. Filtro propio en Panel → Pedidos ("Devolución pendiente").

**Reembolsos y contracargos (3.1c).** Si Mercado Pago informa que un pago se devolvió, está en reclamo o tiene
un contracargo, el pedido lo muestra en la lista y en el detalle, y la tienda recibe un correo. Con el pago
devuelto o en contracargo el pedido no puede avanzar, solo anularse, y no pide registrar la devolución a mano.
Detalle en [MERCADOPAGO.md](MERCADOPAGO.md).

## Resumen (página de entrada, 4.1)

Al entrar al panel (`/admin`), quien tiene `pedidos.ver` llega al **Resumen**; la lista de productos está en
`/admin/productos` (pestaña "Productos"). Quien no ve pedidos entra directo a Productos (o a Mi cuenta).
Cada tarjeta abre la lista ya filtrada:

| Tarjeta | Qué cuenta | Abre |
|---|---|---|
| Despachos por cotizar | Pedidos `por-cotizar` | `/admin/pedidos?estado=por-cotizar` |
| Pedidos por preparar | Pedidos `pagado` | `/admin/pedidos?estado=pagado` |
| Documentos pendientes | Pagados, no anulados, sin boleta ni factura (3.5A) | `/admin/pedidos?pendiente=documento` |
| Devoluciones pendientes | Pagados y anulados sin la devolución registrada (y, para el dueño, el monto por devolver) | `/admin/pedidos?pendiente=devolucion` |
| Productos con poco stock | Stock en su mínimo o menos (4.2), con los 5 más bajos | `/admin/productos?stock=bajo` |
| Solicitudes sin responder | Formularios del sitio en estado "nueva" (sin contar los chats) | `/admin/solicitudes?estado=nueva` |
| Chats listos para comprar | Chats del asistente con la etiqueta "lista para comprar" en estado "nueva" (0 mientras no haya) | `/admin/solicitudes?tipo=chat&etiqueta=lista-para-comprar&estado=nueva` |
| Ventas pagadas: hoy, esta semana, este mes | Pedidos con el pago aprobado (por la fecha del pago), sin los anulados | — |
| Pedidos por estado | Un conteo por estado, incluidos `por-cotizar` y `pendiente-pago` | `/admin/pedidos?estado=…` |

- **Hora de Chile.** El día, la semana (parte el lunes) y el mes se cuentan en `America/Santiago`, con el
  cambio de horario: el día en que el reloj se adelanta empieza a la 01:00 (en Chile el cambio es a la
  medianoche). Un pago del domingo a las 23:30 cuenta el domingo, aunque en UTC ya sea lunes.
- **Montos.** Las ventas en pesos y el monto por devolver solo los ve quien tiene `pedidos.anular` (hoy, el
  dueño): el vendedor ve cada pedido con su total en la lista, pero en el resumen ve cuántos pedidos se
  pagaron, sin la suma de la tienda. No hay un permiso propio para reportes; si el dueño quiere que el
  vendedor vea las ventas, se agrega `ventas.ver` en `packages/shared/src/permisos.ts` y se cambia
  `PERMISO_MONTOS` en `apps/api/src/modules/resumen/resumen.routes.ts`.
- **Stock bajo** sale solo con `catalogo.ver`; **solicitudes y chats** solo con `solicitudes.gestionar`.
- Antes de contar, la API anula las reservas vencidas (igual que la lista de pedidos). Todas las cifras son
  conteos o agregaciones con los índices existentes (`estado`, `pago.estado + estado`, `tipo + chat.etiqueta`).

API: `GET /v1/admin/resumen` (`pedidos.ver`):
`{ generadoEn, zonaHoraria, verMontos, ventas: { dia, semana, mes: { desde, pedidos, monto? } }, pedidosPorEstado, documentosPendientes, devolucionesPendientes: { total, monto? }, stockBajo?: { total, productos }, solicitudesSinResponder?, chatsListos? }`.

## Solicitudes: archivar y borrar (4.8)

- **Archivar** (dueño y vendedor, `solicitudes.gestionar`): la solicitud sale de la lista, del contador de nuevas y del resumen, pero se guarda. Se ve con el filtro Mostrar → Archivadas, y desde ahí se devuelve a la lista. Si la persona vuelve a escribir en un chat archivado o se suscribe de nuevo, vuelve sola.
- **Borrar** (solo dueño, `solicitudes.borrar`): para spam y para quien pide eliminar una solicitud (para todos sus datos, ver [Clientes](#cuando-una-persona-pide-sus-datos)). Pide confirmación, borra de verdad y no se puede deshacer. En el Registro quedan quién, cuándo, el número y el tipo, nunca los datos de la persona.
- **Lo que borrar no alcanza:** el correo de aviso que ya llegó a la tienda, los pedidos de esa persona y los respaldos de MongoDB hasta que vencen (ver [RESPALDOS.md](RESPALDOS.md)).

API:
- `GET /v1/admin/solicitudes?archivadas=1` (`solicitudes.gestionar`): solo las archivadas. Sin el filtro, no aparecen.
- `PUT /v1/admin/solicitudes/:id/archivo` (`solicitudes.gestionar`): `{ "archivada": true | false }`.
- `DELETE /v1/admin/solicitudes/:id` (`solicitudes.borrar`). Los chats responden 404 aquí: se borran con la ruta del asistente.

## Testimonios de clientes (4.10)

- **En la tienda**, `/testimonio` (enlace "Cuéntanos cómo te fue" bajo los testimonios de la portada): nombre como quiere aparecer, comuna o tipo de cliente y qué compró (opcionales), nota de 1 a 5 estrellas, comentario (20 a 400 caracteres) y la casilla de permiso para publicarlo. No pide correo ni teléfono. Tiene el campo trampa de los formularios y el mismo límite por IP. La página no se indexa.
- **Nada se publica solo.** Todo llega "Por revisar". Al recibirlo, un filtro (`packages/shared/src/testimonios.ts`) marca groserías e insultos (también con tildes, números, signos entremedio, letras repetidas o separadas), gestos y emojis ofensivos, enlaces, correos, teléfonos y RUT, texto todo en mayúsculas y relleno. El filtro solo avisa: no borra ni rechaza. Se avisa por correo a `AVISO_SOLICITUDES_A`.
- **Panel → Testimonios** (solo dueño, `testimonios.gestionar`): filtros Por revisar, Aprobado y Rechazado con su conteo; Aprobar, Rechazar (o Sacar de la portada), Volver a revisar y Borrar. Aprobar uno con alertas pide confirmarlo (la API responde 409 sin `confirmar`). Cada cambio queda en el Registro, sin el nombre del cliente.
- **Portada:** `GET /v1/sitio` devuelve en `contenido.testimonios` los aprobados, los 12 más nuevos. Mientras no haya ninguno, siguen los de ejemplo que se editan en Sitio → Testimonios (el editor del sitio y el asistente siempre ven los de ejemplo).

API: `POST /v1/testimonios` (público); `GET /v1/admin/testimonios?estado=`, `PATCH /v1/admin/testimonios/:id` con `{ estado, confirmar? }` y `DELETE /v1/admin/testimonios/:id` (`testimonios.gestionar`).

## Clientes (4.4)

Panel → **Clientes** (solo dueño, `clientes.ver`). La lista se arma sola con los pedidos y las solicitudes: no hay una colección de clientes. Por eso, borrar una solicitud también saca sus datos de aquí, y una archivada no cuenta.

- **Quién es quién:** una persona es un correo. Quien solo dejó teléfono se une al cliente con ese mismo número o queda aparte. Se muestran los últimos datos que dejó. Un chat sin correo ni teléfono no aparece.
- **Compras y total:** la misma regla de las ventas del resumen. Pedidos pagados, sin los anulados ni los devueltos, menos los reembolsos parciales.
- **Excel:** trae lo que se ve con la búsqueda y el filtro: nombre, correo, teléfono, compras, total, último contacto, origen y si pidió recibir ofertas (newsletter). No trae pedidos, mensajes, RUT ni direcciones. Cada descarga queda en el Registro con quién y cuántos clientes.
- **Para mandar ofertas** usa solo a quienes tienen "Sí" en la última columna: los demás no las pidieron.

API (`clientes.ver`): `GET /v1/admin/clientes?q=&origen=&pagina=` (50 por página) y `GET /v1/admin/clientes/exportar?q=&origen=`.

### Cuando una persona pide sus datos

La ley le da derecho a pedir una copia de sus datos y a que se borren. Hoy rige la Ley 19.628, que da **2 días hábiles** para responder (art. 16). La Ley 21.719 da 30 días corridos (art. 11) y rige desde el **15 de octubre de 2027** (la Ley 21.855, publicada el 23-nov-2026, postergó la fecha original del 1 de diciembre de 2026).

1. Confirma que quien pide es la misma persona (que escriba desde ese correo o teléfono).
2. Panel → Clientes → **Sus datos** en la persona. Si no está en la lista, búscala abajo por su correo o teléfono completo: también encuentra lo archivado.
3. Revisa lo marcado. Lo que coincide con su correo viene marcado; lo que coincide solo por teléfono o por nombre (los testimonios no guardan correo ni teléfono) viene sin marcar, porque puede ser de otra persona.
4. **Descargar sus datos** entrega un Excel con un dato por fila, incluidas las notas de la tienda. **Borrar sus datos** pide confirmación y no se puede deshacer.

| Registro | Al borrar |
|---|---|
| Solicitud, suscripción a ofertas, chat, testimonio | Se elimina |
| Pedido anulado que nunca se pagó, 7 días después de su último cambio | Queda sin nombre, correo, teléfono, RUT, dirección, factura ni notas, y su enlace privado deja de abrir. Se conservan productos, montos, región y fechas |
| Pedido con pago (aunque se haya devuelto) o con documento tributario | No se toca. El plazo para borrarlo está por confirmar con el contador |
| Pedido en curso | No se toca hasta que termine |

**Lo que el panel no alcanza:** los correos y WhatsApp de la tienda, Mercado Pago, el sistema del local y los respaldos (30 días). En el Registro quedan los números de lo borrado, no de quién era: si se restaura un respaldo, hay que volver a borrar esos números.

API (`clientes.datos`, por POST para que el correo no quede en los logs): `POST /v1/admin/clientes/datos` con `{ id }`; `POST /v1/admin/clientes/datos/exportar` y `/borrar` con `{ id, claves }`.

### Plazo de conservación de las solicitudes

`SOLICITUDES_CONSERVAR_MESES` (variable de entorno de la API) borra solas, una vez al día, las solicitudes de contacto, mayoristas y reservas de moto que llevan esos meses sin cambios, también las archivadas. **Son 12 meses por defecto** (decisión de Andres, 26-dic-2026) y lo borrado no se recupera desde el panel. Con 0 no se borra nada. No incluye las suscripciones (valen hasta que la persona pide salir) ni los chats (su plazo está en Panel → Asistente). En el Registro queda cuántas se borraron.

## Asistente de la tienda (5.5)

Panel → **Asistente** (diseño en `docs/CHATBOT.md`). El asistente parte **apagado**.

| Pestaña | Quién | Qué hace |
|---|---|---|
| Conversaciones | Dueño y vendedor (`solicitudes.gestionar`) | Los chats del asistente (solicitudes de tipo `chat`, número `A-AAMM-0001`) con su puntaje, la etiqueta "Consulta" o "Lista para comprar", filtro por etiqueta y estado, y la conversación completa. Son las mismas que en Solicitudes → "Chats del asistente". El dueño puede **borrar** una conversación para atender una solicitud de supresión (Ley 21.719): se borra de verdad, con confirmación, y queda en el registro. |
| Preguntas sin respuesta | Ver y marcar: dueño y vendedor. Convertir: dueño | Lo que el asistente no entendió, sin datos personales, agrupado y ordenado por veces. Se marca resuelta, ignorada o pendiente, o se **convierte** en sinónimo de un término del catálogo, en palabra clave de una pregunta frecuente o en una pregunta frecuente nueva (queda resuelta). |
| Configuración | Dueño (`asistente.configurar`) | Encendido, WhatsApp al que se deriva, horario de atención humana, aviso de feriados, saludo, aviso de privacidad y su versión, textos para pedir nombre y teléfono y de la casilla de consentimiento, días de retención, pesos y umbral del puntaje, sinónimos y preguntas frecuentes. Lo que la pantalla no muestra (frases, botones, fuera de alcance, plantilla de WhatsApp) se guarda tal como estaba. |
| Inteligencia artificial | Dueño (`asistente.configurar`) | Elegir entre el modo guiado y el modo con IA, el proveedor, el modelo, los topes de gasto y el token (se guarda cifrado y no se vuelve a mostrar). Detalle y API en `docs/ASISTENTE-IA.md`. |
| Probar | Dueño (`asistente.configurar`) | Qué respondería el asistente a un texto con la configuración guardada. Funciona apagado y no guarda nada. |

En Solicitudes, los chats solo cuentan como "nuevos" en el contador si quedaron "lista para comprar".

API (todo detrás de la sesión del panel):
- `GET /v1/admin/asistente` (`asistente.configurar`): `{ sitio, config, actualizado, resumen: { conversaciones, listasParaComprar, sinRespuesta } }`. `sitio` es la sección `asistente` del contenido del sitio (la pública, que lee el widget) y `config` la del motor (`asistente_config`).
- `PUT /v1/admin/asistente` (`asistente.configurar`): `{ sitio, config }` completos, validados con `panelAsistenteSchema` de `packages/shared/src/asistente.ts`. Queda en el registro como `asistente.encendido`, `asistente.apagado` o `asistente.editado`.
- `GET /v1/admin/asistente/sin-respuesta?estado=pendiente|resuelta|ignorada&pagina=1` (`solicitudes.gestionar`): `{ total, pagina, porPagina, pendientes, preguntas }`.
- `PATCH /v1/admin/asistente/sin-respuesta/:id` (`solicitudes.gestionar`): `{ "estado": "resuelta" }`.
- `POST /v1/admin/asistente/sin-respuesta/:id/convertir` (`asistente.configurar`): `{ "destino": "sinonimo", "termino": "bateria", "palabra": "pilas" }`, `{ "destino": "pregunta", "preguntaId": "horario", "palabra": "…" }` o `{ "destino": "pregunta-nueva", "palabra": "…", "pregunta": { "id", "titulo", "respuesta" } }`. 404 si la pregunta frecuente no existe, 409 si el identificador nuevo ya existe.
- `POST /v1/admin/asistente/probar` (`asistente.configurar`): `{ "texto": "…" }` → `{ intencion, bloques, botones, sinRespuesta, ia }`.
- `DELETE /v1/admin/asistente/conversaciones/:numero` (`asistente.configurar`): borra un chat.
- `GET /v1/admin/solicitudes?tipo=chat&etiqueta=lista-para-comprar` (`solicitudes.gestionar`): los chats, con `chat: { puntaje, etiqueta, mensajes }`.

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
- **Compras simultáneas:** si varios clientes van por la última unidad, se vende una sola vez y los demás reciben el aviso de que no queda stock. Los productos de un carro se reservan siempre en el mismo orden, así dos carros con los mismos productos no se rechazan entre sí.
- **Si la API se cae a la mitad de un pedido, el stock no se pierde.** Cada reserva o devolución deja una marca en el producto en el mismo cambio que mueve su stock (`operacionesStock`), y el pedido guarda lo que le falta por mover. El barrido de vencimientos (cada `PEDIDOS_VENCER_MINUTOS`) revisa lo que lleva más de 5 minutos a medias: devuelve las reservas sin pedido (motivo "Reserva sin pedido: la compra se cortó antes de guardarse"), termina las devoluciones y reservas cortadas, y lo deja en el log como advertencia. Si el dueño escribe el stock en la ficha antes de eso, queda el número que escribió. El detalle está en `apps/api/src/modules/pedidos/stock-pedidos.ts`.
- **Ensayo local:** `docker compose up -d mongo` y `node scripts/ensayo-stock.mjs` prueban las compras simultáneas, la API muerta en medio de una ráfaga de pedidos y la carga con 2.567 productos (cerca de un minuto, en una base propia que se borra al terminar).
- Los movimientos manuales también quedan en el **Registro de cambios** (`inventario.entrada`, `inventario.merma`, `inventario.ajuste`).
- **Stock de muestra:** los productos del catálogo inicial parten con un stock inventado (`stockDeMuestra`, lo pone `npm run seed`). Mientras nadie lo confirme, la tienda, el asistente y el MCP no publican el número, dicen "Consultar disponibilidad" y solo dejan cotizar por WhatsApp; la API tampoco los vende en línea (409). Se confirma al ponerle un SKU (si ya venía con uno en el catálogo inicial, no basta), al escribir el stock en la ficha (aunque sea el mismo número: el campo parte vacío) o al cambiarlo con el Excel o la sincronización. Una entrada o merma en Inventario no lo confirma, porque suma o resta sobre el número inventado (decisión de Andres, 24-dic-2026).
- **Stock mínimo:** en la ficha del producto (`stockMinimo`, 0 = sin alerta). Cuando el stock llega al mínimo o baja de él, la lista de productos muestra el aviso "Stock bajo" y un filtro.
- Los productos que ya existían quedan con mínimo 0 y su historial parte vacío: no se migró ni borró nada. Se guarda en la colección `movimientos_inventario` y solo se agregan entradas.

API:
- `GET /v1/admin/inventario/:id/movimientos?pagina=` (`catalogo.ver`): historial, lo más nuevo primero, 30 por página.
- `POST /v1/admin/inventario/:id/movimientos` (`inventario.movimientos`): `{ "tipo": "entrada" | "merma", "cantidad": 5, "motivo": "…" }` o `{ "tipo": "ajuste", "cantidad": -2, "motivo": "…" }`. Responde 201 con el movimiento y el producto.
- `GET /v1/admin/inventario/stock-bajo` (`catalogo.ver`): productos con `stockMinimo > 0` y `stock <= stockMinimo` (para el dashboard de la tarea 4.1).

## Familias del catálogo (4.6)

Panel → **Categorías** (solo dueño, `catalogo.editar`).

- **Crear:** pide un nombre y una primera subcategoría. La dirección sale del nombre (`/ropa-y-proteccion`) y después no cambia. No puede repetirse ni ocupar una página de la tienda (`RUTAS_RESERVADAS` en `packages/shared/src/tipos.ts`: si se agrega una página nueva a la tienda, se suma ahí).
- **En la tienda** aparece al tiro, sin publicar de nuevo: en el menú dentro de "Más", en los filtros del catálogo y con su propia página.
- **Borrar:** solo si no tiene productos, contando los ocultos (409 si tiene). Repuestos, Lubricantes y Accesorios no se borran, porque el inicio, el pie y las redirecciones enlazan a ellas.
- **Al publicar el sitio de nuevo** la página se dibuja para Google y entra al mapa del sitio. Antes de eso, en Hostinger, entrar directo a su dirección responde con código 404 aunque la tienda la muestre, igual que con un producto recién creado.

API (`catalogo.editar`): `POST /v1/admin/familias` con `{ "nombre": "…", "subcategorias": [{ "slug": "…", "nombre": "…" }] }` y `DELETE /v1/admin/familias/:id`.

## Motos compatibles (2.3)

Cada producto tiene una lista de motos: marca, modelo y, opcionales, cilindrada y años (sin años = todos los del modelo). Con eso el cliente filtra el catálogo por su moto. **Una moto en esa lista es una promesa al cliente: solo va lo que el dueño confirmó.** Se carga de tres formas (permiso `catalogo.editar`):

1. **En grupo** (Panel → Productos → **Motos compatibles**, `/admin/motos-compatibles`): se elige una moto sugerida o se busca por nombre, subcategoría o SKU, se marcan los productos y se confirma la moto para todos juntos. Se suma a las que ya tenían. "Deshacer" la quita de esos mismos productos.
2. **Por Excel**, columna **Motos compatibles**: marca y modelo, cada moto separada por punto y coma (o en otra línea), con cilindrada y años entre paréntesis: `Honda CG125 (125 cc, 1990-2005); Yamaha FZ16; Suzuki GN125 (desde 2010)`. Reemplaza la lista del producto. Celda vacía = no cambia; 0 = quita todas. Lo que no se entiende es un error, no se adivina. Si falta una marca, se agrega a `MARCAS_MOTO` (`packages/shared/src/compatibilidad.ts`).
3. **De a uno**, en la ficha del producto.

**Sugerencias:** salen del nombre del producto ("FILTRO AIRE GN125" → Suzuki GN125). No se guardan ni se ven en la tienda, el asistente o el MCP hasta que alguien las confirma. En el Excel van en una columna aparte que no se lee al subir. Si el nombre parece traer años, una versión (V2, NEW) u otra moto, llevan un aviso y "Marcar" no las incluye. Con los nombres del Excel del dueño (23-dic-2026) proponen moto para 1.022 de 2.012 repuestos, en 177 modelos; 166 llevan aviso. No se proponen nombres que usan muchas motos (CG150, GY6, GXT200, Express): esos se asignan buscando el texto. Los modelos reconocidos están en `apps/api/src/modules/catalogo/modelos-moto.ts`.

**En la tienda:** el filtro (marca, modelo, cilindrada y año) aparece en el catálogo cuando hay al menos una moto confirmada, y ofrece solo las confirmadas. Con una moto elegida se ven solo los productos confirmados, y se dice cuántos no tienen motos cargadas, con enlace a WhatsApp. "CB 190R" y "CB190R" son el mismo modelo; "CB190" y "CB190R", no.

API:
- `GET /v1/productos?moto=Marca|Modelo|Año|Cilindrada`: solo la marca es obligatoria. El MCP (`buscar_productos`) recibe lo mismo en `moto`.
- `GET /v1/admin/catalogo/compatibilidad/sugerencias`: `[{ id, moto, avisos }]`.
- `POST /v1/admin/catalogo/compatibilidad`: `{ "accion": "agregar" | "quitar", "moto": { marca, modelo, cilindrada?, anioDesde?, anioHasta? }, "productos": ["…"] }`. Responde `{ cambiados }`. Queda en el Registro (`item.moto-agregada`, `item.moto-quitada`).

## Fotos sin uso (4.7)

Panel → **Productos** → **Fotos sin uso** (solo dueño, `fotos.limpiar`). Muestra las fotos subidas que hoy nada usa (reemplazadas o subidas y nunca guardadas), con miniatura, fecha, peso y quién la subió. Vienen marcadas; se desmarcan las que se quieran conservar y se confirma. **Nunca corre sola y no se puede deshacer.**

Qué se conserva siempre:

- Una foto nombrada en cualquier colección de MongoDB: productos y motos (también ocultos y borrados), su foto original para "Restaurar original", galerías, contenido del sitio, familias, pedidos y solicitudes. Se busca en toda la base, así que una pantalla nueva que guarde fotos queda cubierta sin tocar la limpieza. Lo único que no cuenta como uso es el registro de cambios.
- Los dos tamaños, si se usa uno.
- Lo subido o asignado a algo en los últimos 7 días (`DIAS_GRACIA_FOTOS`), por si está en un formulario sin guardar.

Al confirmar, la API revisa todo otra vez y borra solo lo que sigue sin uso. Si alguien guarda una de esas fotos en ese momento, o desde una pestaña antigua, recibe "Súbela de nuevo" en vez de quedar con una foto rota. **Código nuevo que guarde fotos** tiene que llamar a `reservarFotos` (`modules/fotos/fotos.service.ts`) antes de escribir en la base.

Si una foto reemplazada se borra, los datos para buscadores de las páginas ya publicadas pueden apuntar a ella hasta la próxima publicación de la tienda; lo que ve el cliente no cambia, porque viene de la API.

API: `GET /v1/admin/fotos/sin-uso` y `POST /v1/admin/fotos/sin-uso/borrar` con `{ "ids": [...] }` (hasta 200 por vez).

## SKU de los productos (4.11)

El SKU es el mismo código del sistema del local. Es un campo del producto en MongoDB (`productos.sku`, opcional) y es la llave del Excel y de la sincronización del inventario.

- **Dónde se escribe:** al crear un producto, en su ficha, o para muchos a la vez con el Excel (columnas Código web y SKU).
- **Dónde se ve:** en la lista de productos, la ficha, el inventario, los pedidos del panel, los correos del pedido, la página del pedido del cliente y la ficha de la tienda. Un producto sin SKU no muestra uno inventado.
- **Buscar:** la lista de productos y la de pedidos buscan por SKU. El filtro **Sin SKU** muestra los que faltan por completar.
- **No se repite** entre los productos vigentes, sin distinguir mayúsculas. El panel dice qué producto ya lo tiene (409, error en el campo `sku`) y la base lo impide con el índice `sku_unico`. Los productos sin SKU no chocan entre sí, y borrar un producto deja libre el suyo.
- **En los pedidos** queda el SKU que tenía el producto al comprar: cambiarlo después no cambia los pedidos anteriores.
- **Si la base ya traía SKU repetidos**, el índice no se puede crear: la API parte igual y, con `SEED_ON_START`, lo avisa en el log. Se corrigen en el panel y se reinicia.

## Excel de productos (2.2)

Panel → Productos → **Descargar o subir Excel** (`/admin/planilla`). El vendedor solo puede descargar.

**Descargar** entrega un `.xlsx` con todos los productos vigentes, también los ocultos. Las motos no van. Columnas: SKU, Nombre, Precio, Precio oferta, Stock, Visible, Familia, Subcategoría, Marca, Motos compatibles, Motos sugeridas (sin confirmar) y Código web. Trae además la hoja **Familias**, con los nombres válidos para llenar Familia y Subcategoría.

**Subir** acepta `.xlsx` y `.csv` de hasta 5 MB y 20.000 filas. Primero muestra qué cambiaría, las filas con errores y los SKU que no están en la tienda. Nada se guarda hasta tocar "Aplicar", y ahí se elige qué datos aplicar (por ejemplo, precios sí y stock no).

- **A qué producto va cada fila:** si la fila trae Código web, se usa ese. Si no, el SKU, sin distinguir mayúsculas ni espacios a los lados. Para ponerle el SKU a un producto que no lo tiene, la fila necesita el Código web.
- **Qué se cambia:** SKU, precio, precio oferta, stock, visible (Sí o No), familia con su subcategoría y motos compatibles. Las demás columnas son para guiarse y no se leen (salvo el Nombre al crear, abajo). Nunca borra productos.
- **Celda vacía o columna que falta:** no cambia nada. Para quitar una oferta se escribe 0.
- **Familia y Subcategoría:** van juntas, con el nombre que tienen en Categorías (o su dirección), sin importar mayúsculas ni tildes. Si no existen, la fila es un error que muestra las opciones (una subcategoría que falta se puede crear, ver abajo). Con la misma familia se puede escribir solo la subcategoría. Un producto con familia no puede volver a quedar sin ella.
- **Subcategorías que faltan:** la revisión las lista con su familia, la primera fila que las usa y cuántos productos tienen. Al marcar **Crear N subcategorías** se revisa de nuevo contando con ellas; se crean al aplicar, solo las que usen los productos que se guardan, y aparecen en el menú de la tienda. Sin marcarla, esas filas son errores. No se crean familias, y una familia admite hasta 40 subcategorías. Queda en el Registro de cambios como `familia.editada` con el nombre del archivo.
- **Motos compatibles:** ver [la sección siguiente](#motos-compatibles-23).
- **Completar muchos productos de una vez:** descargar el Excel, filtrar Familia = "Sin familia", llenar Familia, Subcategoría y Visible = Sí, y subirlo. Un producto sin familia no se puede mostrar: hay que escribirla en la misma fila. Si se va a mostrar uno sin foto, la revisión lo avisa.
- **Agotados:** si una fila trae stock 0 y el archivo no dice si se ve (sin columna Visible o con la celda vacía), el producto **se oculta** en la tienda; en la revisión aparece como cambio de Visible, con el aviso "Sin stock en el archivo". Si vuelve a tener stock, no se muestra solo: se desmarca Oculto en su ficha o se sube con Visible = Sí. Con la columna Visible llena, manda esa columna.
- **Títulos:** se buscan en las primeras 20 filas, sin importar mayúsculas ni tildes. Los números pueden venir como 12990, "12.990" o "$ 12.990".
- **Errores:** una fila con cualquier error no se aplica; las demás sí. Un producto repetido o un SKU que quedaría en dos productos es un error.
- **Si la tienda cambió después de revisar** (por ejemplo, por una venta), al aplicar responde 409 y pide revisar de nuevo. No aplica nada.
- **Stock:** queda en el número del archivo. Un archivo viejo puede devolver unidades ya vendidas: en ese caso se desmarca Stock. Cada cambio queda como movimiento de **ajuste** con el motivo "Importado desde Excel".
- **Precio, oferta y visible** se guardan como en el editor: "Restaurar original" sigue funcionando. Cada producto queda en el Registro de cambios con el nombre del archivo (`item.importado`).
- **Crear productos nuevos:** si el archivo trae **Nombre (o Producto) y Precio**, los SKU que no están en la tienda aparecen como "Nuevos para crear" y se crean solo si se marca **Crear N productos nuevos** antes de aplicar. Si la fila trae Familia y Subcategoría, se crea ahí, y con Visible = Sí queda publicado; el Excel del dueño no trae esas columnas, así que cada uno queda **oculto, sin foto y sin familia** ("Sin familia / Por asignar" en el panel), con marca Genérico, el nombre y el precio **tal como vienen en el archivo** (el precio del dueño ya trae IVA) y el stock como primera entrada del inventario. No sale en la tienda, en el buscador ni en el asistente. Para publicarlo: abrir su ficha, elegir familia y subcategoría, agregar foto y desmarcar Oculto, o completarlos juntos con la planilla (arriba); mientras siga sin familia, el panel no deja mostrarlo. Cada uno queda en el Registro de cambios como `item.creado` con el nombre del archivo. Una fila sin nombre o sin precio, o con un SKU repetido, es un error. Si el archivo no trae esas columnas, los SKU que faltan solo se listan como "no están en la tienda", como antes. Subir de nuevo el mismo archivo no los duplica: ya están en la tienda con ese SKU.
- **Con la sincronización del local (2.5) encendida**, el sistema del local vuelve a mandar en precio y stock en la siguiente vuelta, salvo en los productos manuales.

**Excel de stock del dueño (23-dic-2026):** trae Producto, SKU, Stock y Precio Venta Bruto, y se sube sin tocarlo. Actualiza los productos de la tienda que ya tienen SKU, y los demás se pueden crear ocultos y sin familia (ver "Crear productos nuevos"). Para no duplicar un producto que ya está en la tienda sin SKU, primero conviene subir una planilla con Código web y SKU (el cruce propuesto calza 34 de 162). **"Precio Venta Bruto" ya incluye IVA** (confirmado el 23-dic-2026): es el precio con que se vende, igual que guarda la tienda, así que se toma tal cual. **Agotados (23-dic-2026, vía Andres):** el dueño puede incluirlos en el archivo con stock 0, y quedan ocultos (ver "Agotados" arriba). Un producto que simplemente no viene en el archivo **conserva el stock anterior**: no se toca. El archivo no va en el repo, porque tiene precios y stock del negocio.

**Ajustar el formato:** los títulos, su orden y los otros nombres aceptados al subir están en un solo lugar, `COLUMNAS_PLANILLA` (`packages/shared/src/planilla.ts`). Por ejemplo, si el archivo del local titula el precio "Valor venta", se agrega a `alias`.

API:
- `GET /v1/admin/catalogo/exportar` (`catalogo.ver`).
- `POST /v1/admin/catalogo/importar/revisar` (`catalogo.editar`): multipart con `archivo` y, opcional, `crearSubcategorias` (`si` para contar con las subcategorías que faltan). Responde la revisión y su `huella`. No escribe nada.
- `POST /v1/admin/catalogo/importar/aplicar` (`catalogo.editar`): multipart con el mismo `archivo`, la `huella`, `campos` separados por comas y `crear` (`si` para crear los productos nuevos; por defecto `no`) y `crearSubcategorias` con el mismo valor de la revisión. Responde `{ aplicados, creados, subcategoriasCreadas, fallidos }`.

## Caché del catálogo público

`GET /v1/catalogo` y `GET /v1/sitio` (lo que lee la tienda en cada visita) salen de una **caché en memoria** de la API (`apps/api/src/modules/catalogo/cache-publica.ts`): el cuerpo ya serializado y comprimido (brotli y gzip) con un ETag fuerte. Un 304 o un 200 repetido no consulta MongoDB. Las cabeceras siguen siendo `Cache-Control: no-cache`, así que el navegador revalida en cada visita y **lo que cambia el dueño se ve al tiro** (con una sola instancia de la API).

**Se invalida con cada escritura** a través de un único punto, `invalidarCatalogo()`, llamado después de que MongoDB confirmó el cambio:

| Quién escribe | Dónde se invalida |
|---|---|
| Panel: editar precio, oferta, nombre, foto u ocultar; restaurar (`PUT /admin/items/...`, `.../restaurar`) | `admin/items.service.ts` → `editarItem` (productos y motos) |
| Panel: ficha del producto o de la moto (categoría, SKU, manual, compatibilidad, galería...) | `editarFichaProducto`, `editarFichaMoto` |
| Panel: producto o moto nuevos, y borrar | `crearProducto`, `crearMoto`, `eliminarItem` |
| Panel: crear, editar y borrar una familia | `admin/familias.service.ts` → `crearFamilia`, `actualizarFamilia`, `borrarFamilia` |
| **Todo cambio de stock**: movimientos del panel (4.2), stock en la ficha, ventas al crear un pedido, devoluciones al vencer, anular o fallar el cobro de un pedido, y el stock de la sincronización 2.5 | `inventario/inventario.service.ts` → `moverStock`, `fijarStock` y el deshacer de `anotar` (todo cambio de stock pasa por ahí) |
| Sincronización con el sistema del local (2.5): precios | `inventario-externo/sincronizacion.service.ts` (el stock pasa por `fijarStock`) |
| Configuración del inventario externo (margen de seguridad, que cambia el stock publicado) | `usarInventarioExterno` |
| Editor del sitio (`PUT /admin/sitio`) | `sitio/sitio.service.ts` → `guardarSitio` |
| Panel → Testimonios: aprobar, sacar de la portada o borrar uno aprobado (4.10) | `testimonios/testimonios.service.ts` → `cambiarEstado`, `borrar` |
| Seed y migración desde el PHP | `seed/seed.ts` → `cargarCatalogoInicial`, `seed/migracion.ts` |

Pagar un pedido no cambia stock ni precios (el stock se descontó al crearlo), así que no necesita invalidar. Una escritura nueva a productos, motos, familias o al sitio **tiene que** llamar a `invalidarCatalogo()`; la prueba `apps/api/tests/cache-catalogo.test.ts` cubre cada vía de la tabla.

- **El checkout no usa la caché.** Crear un pedido, cotizarlo y cobrarlo leen precio, stock y costos de envío directo de MongoDB (`crearPedido`, `obtenerSitio`). La caché es solo de las dos rutas públicas; el panel (`GET /v1/admin/sitio`, `/v1/admin/items`) tampoco la usa.
- **TTL de respaldo: 30 s** (`TTL_CACHE_MS`). Con **varias instancias** de la API, una escritura solo invalida la memoria de la instancia que la recibió: las demás pueden mostrar el dato viejo hasta 30 s. Lo mismo con cambios hechos fuera de la API (scripts, consola de Atlas). La app Node.js de Hostinger normalmente corre un solo proceso (confirmarlo al publicar). Si se escala a varias, o hay que bajar esa ventana, usar un aviso compartido (por ejemplo un change stream de MongoDB o Redis) en vez de bajar el TTL.
- La cabecera `X-Cache: HIT | MISS` dice si la respuesta salió de la memoria.
- Las lecturas públicas cacheables (`GET /v1/catalogo`, `/v1/sitio`, `/v1/fotos/*`) tienen su propio tope por IP (1.200 por minuto) y no gastan el general de 300, para que varios clientes detrás de la misma IP no reciban 429 (R16).

## Usuarios

- **El primer dueño** se crea en el servidor con `npm run crear-admin -w @motos360/api -- correo` (pide la clave sin mostrarla; también puede venir en `ADMIN_PASSWORD`) (o con `ADMIN_EMAIL` y `ADMIN_PASSWORD` en el primer arranque). Ver [DESPLIEGUE.md](DESPLIEGUE.md).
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
productos y motos (editar, ficha, crear, borrar, restaurar), movimientos de inventario (entradas, mermas y ajustes), categorías, fotos subidas y fotos borradas por falta de uso, contenido del sitio, pedidos (cambio de estado, anulación, notas y seguimiento), solicitudes, usuarios (crear, cambiar rol, desactivar, reactivar) y cambios de clave.

Nunca guarda claves, hashes ni enlaces de recuperación. Se guarda en la colección `auditoria` de MongoDB y solo se agregan entradas. API: `GET /v1/admin/auditoria?entidad=&pagina=`.

## Accesibilidad (6.4, tarea 7 de docs/AUDITORIA-ACCESIBILIDAD.md)

El panel se usa con teclado y lector de pantalla con el mismo criterio que la tienda (WCAG 2.1 AA). Al agregar una pantalla:

- **Campos**: usa `Campo` con `id` y los controles de `campos.tsx` (`Texto`, `Numero`, `PrecioInput`, `Seleccion`, `Entrada` para fechas, archivos o claves). `Campo` une la ayuda o el error al control (`aria-describedby`), marca `aria-invalid` y anuncia el error (`role=alert`). Los campos de las filas de `ListaEditable` llevan `etiqueta` (por ejemplo "Medio de pago 2") y la lista recibe `nombreFila` para que Subir, Bajar y Quitar digan de qué fila son.
- **Errores**: un error de validación va junto a su campo y el foco va a él (`useErrorCampo` o `enfocarPrimerError`). Los avisos generales van con `Mensajes` (error con `role=alert`, aviso con `role=status`).
- **Foco**: no uses `outline-none` en campos ni botones (el anillo plateado de `:focus-visible` está en `index.css`); el borde de los campos es `borde-campo` (≥ 3:1). Un `input type=file` oculto va dentro de su `label`, que muestra el foco con `has-[:focus-visible]:outline-2`. Los botones de envío usan `aria-disabled` (con una guarda en el `onSubmit`) en vez de `disabled`, para que el foco no se pierda mientras guardan. Si una acción saca de la lista el elemento con foco, el foco va al conteo de la lista.
- **Navegación**: cada sección tiene un `h1`; al cambiar de sección, y al entrar desde el login, el foco va a él y la pestaña del navegador se titula por sección (`tituloPanel` en `PanelApp.tsx`). Hay un enlace "Saltar al contenido".
- **Nombres**: un botón o enlace solo con icono lleva texto `sr-only` ("Mi cuenta", "Ver sitio" y "Salir" usan `lg:sr-only xl:not-sr-only` en el encabezado, nunca `hidden`). Los enlaces que abren otra pestaña lo dicen en texto `sr-only`.
- **Contraste**: botones `bg-marca text-white` (5,29:1 con el rojo #d41a23). Texto rojo sobre fondo oscuro con `text-marca-claro`.
- **Confirmaciones**: el panel usa `window.confirm` (nativo, accesible). Si algún día se cambia por una ventana propia, usa `useDialogo` (`ui/hooks/useDialogo.ts`).

Verificación: axe-core con Playwright en 1280×800 y 375×812 (login, resumen, productos, editor, pedidos, detalle, solicitudes, asistente, sitio, usuarios, categorías, cuenta, nuevo producto y sus estados con error) da 0 violaciones; las pruebas `apps/web/tests/demo/panel*.mjs` revisan nombres, `aria-invalid` y foco.
