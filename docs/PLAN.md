# Plan de trabajo: Motos 360 a producción (MERN)

> Documento vivo para el orquestador. Va en `docs/PLAN.md` de la rama `integracion`.
> El orquestador marca el estado de cada tarea (⬜ pendiente · 🟨 en curso · ✅ lista · ⛔ bloqueada) y anota el PR.

## 0. Reglas de trabajo

1. **Rama base:** `integracion`. Cada tarea se hace en una rama nueva que sale de `integracion` (`feat/…`, `fix/…`, `chore/…`, `docs/…`) y entra por Pull Request a `integracion`.
2. **Ramas protegidas:** nunca se hace push, merge ni force-push a `main` ni a `chore/deploy-hostinger` sin un "sí" explícito en el chat para esa acción. `chore/deploy-hostinger` es el sitio estático que está en línea para vender por solicitud del dueño: **no se toca** hasta el corte de la Fase 8.
3. **Despliegues:** no se ejecuta `scripts/deploy-hostinger.sh` ni se publica nada en Hostinger sin un "sí" explícito.
4. **Secretos:** solo como variables de entorno. Nunca se suben `.env`, claves de Mercado Pago, SMTP, JWT, MongoDB ni claves SSH al repo.
5. **Datos:** cualquier acción que pueda borrar o pisar datos (seed sobre una base real, migraciones, `docker compose down -v`) se avisa antes y espera confirmación.
6. **Una tarea, un PR.** El PR describe qué cambia, cómo probarlo y qué queda pendiente.

### Trabajo con agentes en paralelo
- Máximo 4 agentes a la vez. Cada uno en su propia rama y su propio git worktree, y en una sola tarea del plan.
- Solo corren en paralelo tareas que no toquen los mismos archivos. Los cambios a `packages/shared`, a los modelos de MongoDB o a `package.json` y `package-lock.json` se hacen de a uno y antes de lo que dependa de ellos.
- Cada agente recibe el número de tarea, los archivos que puede tocar, los criterios de aceptación y la definición de "lista", y corre lint, pruebas y build antes de entregar.
- El orquestador revisa cada entrega antes de abrir el PR y hace los merges a `integracion` de a uno, corriendo lint, pruebas y build después de cada merge.
- Ningún agente hace push a `main` ni a `chore/deploy-hostinger`, despliega ni borra ramas o datos. Las reglas de esta sección valen igual para ellos.
- Las auditorías (seguridad, rendimiento, accesibilidad) las hace un agente de solo lectura que entrega hallazgos; las correcciones van después como tareas aparte.
- Antes de lanzar agentes, el orquestador muestra el reparto (agente, tarea, rama, archivos) y espera el visto bueno.

### Definición de "lista" (para cada tarea)
- `npm run lint`, `npm test` y `npm run build` pasan (en local o en el CI).
- Hay pruebas nuevas o actualizadas para el comportamiento que cambia.
- La documentación afectada está al día (README, `docs/`).
- No deja `TODO` sin registrar en este plan.
- Se probó en un celular (375 px) y en escritorio cuando cambia la interfaz.

## 1. Estado actual de `integracion` (19-dic-2026)

**Listo:**
- Monorepo con workspaces npm: `apps/web` (React 19, Vite, Tailwind 4), `apps/api` (Express 5, MongoDB/Mongoose, pino, helmet, límites de solicitudes, CSRF por origen) y `packages/shared` (tipos y validación con zod).
- Docker compose con Mongo, la API y la tienda.
- Catálogo, motos, familias y contenido del sitio servidos por la API. Seed que no pisa lo editado.
- Panel `/admin` con sesión por cookie HttpOnly y bloqueo tras 5 intentos: crear, editar y borrar productos y motos, ficha, stock, fotos (1200 y 480 px, guardadas en MongoDB), categorías, contenido del sitio, pedidos y solicitudes.
- Compra en línea: carro, checkout, Mercado Pago Checkout Pro, webhook firmado y verificación del pago, stock reservado y devuelto al anular, despacho por retiro, RM o regiones.
- Formularios (contacto, mayorista, reserva de moto, newsletter) con aviso por SMTP.
- SEO y agentes: prerender HTML y Markdown, sitemap, `llms.txt`, JSON-LD, 404 real, servidor MCP de solo lectura y WebMCP.
- Pruebas: vitest en la API y pruebas de la tienda contra la API real. Ambas necesitan MongoDB.
- Guía de despliegue (`docs/DESPLIEGUE.md`): Atlas, API Node en Hostinger y tienda estática.

**Comprobado hoy** (commit `92696df`, Node 22, `mongo:7` en Docker): `npm run lint` sin errores. `npm test` en verde: 80 pruebas de la API y 10 grupos de pruebas de la tienda. `npm run build` compila, con un aviso: el bundle principal pesa 576 kB (182 kB gzip). `npm audit`: **2 vulnerabilidades críticas** en el driver `mongodb` que trae `mongoose` 8 (ver Riesgos).

**Correcciones tras revisar el código (19-dic-2026):**
- La compatibilidad repuesto-moto **ya existe** en el modelo (`compatibilidad: [{ marca, modelo, anioDesde, anioHasta }]`), se edita producto por producto en el panel y el catálogo ya filtra con `?moto=` en la tienda. Lo que falta son los datos (los 162 productos la tienen vacía, por eso el filtro no filtra), la cilindrada, la edición masiva y el filtro en la API. La tarea 2.3 se ajustó.
- No existe `src/lib/analytics.ts`: la tarea 7.3 tiene que crearlo.
- La venta en línea viene **apagada** en el seed (`tienda.ventaEnLinea: false`, `horasParaPagar: 2`).
- `chore/deploy-hostinger` tiene un commit que no está en `integracion` ("Panel /admin: cambiar el título del producto o moto", sobre la API PHP del sitio estático). En el panel MERN el nombre ya se edita; hay que confirmarlo en el corte (8.6).
- La rama `claude/project-thread-rpsr7o` está construida sobre el sitio estático, no sobre el monorepo: lo de 1.2 se porta a mano en `apps/web`, no con cherry-pick.

**Riesgos que no estaban en el plan:**
- `npm audit`: 2 críticas en `mongodb` (redirección SRV, respuestas cruzadas por timeout, fuga de token OIDC). El arreglo exige `mongoose` ≥ 9.11.5, un cambio mayor. Se adelanta a la Fase 1 (tarea 1.6).
- Si falta `MP_WEBHOOK_SECRET`, la API acepta avisos de pago sin verificar la firma (`pasarela.ts`). No se pueden marcar pedidos como pagados con avisos falsos, porque el pago siempre se confirma consultando a Mercado Pago (`consultarPago`); el riesgo es abuso o volumen de consultas a Mercado Pago. Severidad media. Igual se exige la clave con `NODE_ENV=production` (tarea 1.7).
- Las fotos aceptan hasta 10000 × 10000 px: con `sharp`, una foto así puede usar cientos de MB de RAM en un plan compartido de Hostinger (6.1).
- Un pedido sin pagar retiene stock 2 horas y se permiten 20 por hora por IP: alguien podría dejar sin stock productos escasos (3.2 y 6.1). **Resuelto en 3.2 (#47):** máximo 2 pendientes por IP o correo, límite propio para crear pedidos, tope por línea según stock y `horasParaPagar` ≤ 24.
- El token privado del pedido (`?t=`) queda escrito en los logs de acceso (6.1).
- La API no maneja `unhandledRejection` ni `uncaughtException` (6.6).
- La política de privacidad cita la Ley 21.719 (datos personales, postergada al 15 de octubre de 2027 por la Ley 21.855; hoy rige la Ley 19.628): el abogado debe revisarla (7.1).

**Falta o hay que decidir:**
- No hay CI (no existe `.github/`).
- Los datos comerciales son de demostración (`docs/DATOS-POR-CONFIRMAR.md`). Los datos de compatibilidad repuesto-moto están vacíos, así que el buscador "por moto" no filtra.
- No hay boleta electrónica (SII).
- No hay chatbot de atención.
- El panel MERN es más acotado que el demo antiguo de `main`: no tiene dashboard, ventas del local (POS), clientes, campañas ni bodega con movimientos.
- No hay cuentas de cliente: el cliente sigue su pedido con un enlace privado.
- Faltan monitoreo, respaldos automáticos, ambiente de staging y analítica.
- Tres detalles de SEO y WebMCP de la rama `claude/project-thread-rpsr7o` no están portados.
- De las 27 ramas del remoto, 23 no tienen cambios pendientes respecto de `integracion` (la 24.ª será `claude/project-thread-rpsr7o` cuando se cierre la 1.2).

## 2. Ruta de fases

| Fase | Tema | Prioridad | Depende de |
|---|---|---|---|
| 1 | Base de trabajo: CI, orden del repo, pendientes de ramas, vulnerabilidades críticas | Bloqueante | — |
| 2 | Datos reales y carga masiva | Bloqueante | 1 |
| 3 | Compra en línea completa, despacho y boleta | Bloqueante | 1 |
| 4 | Panel del dueño para operar el negocio | Importante | 1, 2 |
| 5 | Chatbot de atención | Importante | 1, 2 |
| 6 | Calidad: seguridad, rendimiento, accesibilidad y pruebas | Bloqueante | 3, 4, 5 |
| 7 | Legal, analítica y presencia | Bloqueante | 3 |
| 8 | Infraestructura y salida a producción | Bloqueante | 6, 7 |
| 8B | Mayoristas en línea | Importante | 8 |
| 9 | Después del lanzamiento | Mejora | 8 |

Las fases 2 y 3 pueden avanzar en paralelo, y también la 4 y la 5.

---

## Fase 1. Base de trabajo

**Objetivo:** que cada cambio se pruebe solo y que el repo refleje un único proyecto.

| # | Tarea | Rama | Aceptación | Estado |
|---|---|---|---|---|
| 1.1 | CI con GitHub Actions: en cada PR a `integracion` y `main`, `npm ci`, lint, pruebas con un servicio `mongo:7` y build | `chore/ci` | El check aparece en el PR y falla si falla cualquier paso | ✅ PR #24 |
| 1.2 | Portar de `claude/project-thread-rpsr7o`: rutas `/about`, `/terms` y `/privacy` con redirección 301 (Router y `.htaccess`), enlaces del pie con `rel="terms-of-service"` y `rel="privacy-policy"`, registro WebMCP temprano en `index.html` y en `navigator.modelContext` y `document.modelContext` a la vez | `fix/seo-agentes` | Pruebas `seo.mjs` y `webmcp.mjs` actualizadas y en verde | ✅ PR #25 |
| 1.3 | Plantilla de PR, `.nvmrc` (Node 22), `CONTRIBUTING.md` corto con las reglas de la sección 0 | `chore/repo` | Archivos en el repo | ✅ PR #26 |
| 1.4 | Lista de ramas ya integradas para borrar (las 24 sin cambios pendientes). **Se borran solo con un "sí"** | — | Lista entregada y aprobada | 🟨 lista en el Anexo A, esperando el sí |
| 1.5 | Protección de ramas en GitHub para `main` y `chore/deploy-hostinger` (PR obligatorio, CI en verde). Lo activa el dueño del repo; el orquestador entrega los pasos | — | Confirmado por el equipo | 🟨 pasos en el Anexo B, falta que el dueño del repo los active |
| 1.6 | Subir `mongoose` a 9 (≥ 9.11.5) para cerrar las 2 vulnerabilidades críticas del driver `mongodb`; revisar los cambios mayores (tipos, `strictQuery`, callbacks) | `fix/mongoose-9` | `npm audit` sin críticas; lint, pruebas y build en verde | ✅ PR #28 (mongoose 9.13.6; el CI ahora falla con críticas) |
| 1.7 | `MP_WEBHOOK_SECRET` obligatorio cuando `NODE_ENV=production` y la venta en línea está activa: la API no arranca sin él | `fix/webhook-secreto` | Prueba que rechaza un aviso sin firma en producción | ✅ PR #27 |
| 1.8 | Pago simulado seguro por defecto (hallazgo A1 de `docs/AUDITORIA-SEGURIDAD.md`): solo con `PAGO_SIMULADO=true` explícito y `NODE_ENV` `development` o `test`, nunca con `production`; sin `NODE_ENV` la API funciona como `production`; venta en línea encendida sin `MP_ACCESS_TOKEN` → `POST /v1/pedidos` responde 503 y el arranque deja un error en el log; `/simulado` exige `?t=`; la API registra qué pasarela quedó activa. docker-compose usa `NODE_ENV=development` + `PAGO_SIMULADO=true` | `fix/pago-simulado` | `apps/api/tests/pago-simulado.test.ts` cubre cada caso | ✅ PR #30 |

## Fase 2. Datos reales y carga masiva

**Objetivo:** que la tienda muestre información real del negocio y que el dueño pueda mantenerla sin el equipo técnico.

| # | Tarea | Rama | Aceptación |
|---|---|---|---|
| 2.1 | Recolectar con el dueño todo lo de `docs/DATOS-POR-CONFIRMAR.md`: contacto, condiciones, motos, precios, stock, testimonios, foto del local, video | — | Documento completo; sin marcas `CONFIRMAR` en el código |
| 2.2 | Importar y exportar el catálogo en Excel o CSV desde el panel: precio, oferta, stock, SKU y visibilidad por SKU, con vista previa de cambios y reporte de errores antes de aplicar. **Prioridad menor (20-dic-2026):** queda para la carga inicial y como respaldo si la sincronización 2.5 no está disponible. **Adelantada (21-dic-2026, pedido del dueño):** se hace antes de la 2.5, como respaldo mientras no esté el nombre y la API del sistema del local; se lanza en la próxima tanda **Estado (22-dic-2026):** ✅ hecha por el frente A en el PR #98. Exporta en `.xlsx` e importa `.xlsx` y `.csv`; detalle en `docs/PANEL.md`. **23-dic-2026:** llegó el archivo del dueño (Producto, SKU, Stock y Precio Venta Bruto) y se lee sin tocarlo. Falta ponerles SKU a los productos de la tienda y decidir qué productos del archivo se venden en la web. **Crear productos (23-dic-2026, pedido de Andres):** si el archivo trae nombre y precio, la importación puede crear los SKU que no están en la tienda, ocultos, sin foto y sin familia hasta que el dueño los complete; el panel no los deja mostrar sin familia. Precio tal cual: "Precio Venta Bruto" ya incluye IVA (confirmado el 23-dic-2026) y la tienda guarda precios con IVA. Los agotados vienen con stock 0 y quedan ocultos (23-dic-2026). **Familia desde el Excel (23-dic-2026):** la planilla también pone familia, subcategoría y visible, para completar muchos productos de una vez | `claude/project-thread-59j2i1`, `claude/importar-crea-productos`, `claude/familia-desde-excel` | Prueba con un archivo de 160 filas que incluya filas con errores; nada se aplica sin confirmar **26-dic-2026:** el Excel también crea las subcategorías que faltan, con vista previa y casilla (#152). |
| 2.3 | Compatibilidad repuesto-moto: el modelo (marca, modelo, años) y el filtro `?moto=` de la tienda ya existen. Falta sumar cilindrada, edición masiva en el panel y en la importación, filtro en la API (`/v1/catalogo?moto=`) y cargar los datos | `feat/compatibilidad-motos` | El buscador del inicio devuelve solo repuestos compatibles; pruebas de API y tienda **Estado (23-dic, frente A):** 2.3a a 2.3d hechas en #127 (cilindrada, filtro en `/v1/productos?moto=`, carga en grupo en el panel y por Excel, y filtro en el catálogo; el buscador del inicio se quitó por pedido del dueño). `/v1/catalogo` queda sin filtro porque se sirve completo desde la caché. Falta 2.3e: que el dueño confirme las motos. |
| 2.4 | Cargar los datos reales en la base de staging (Fase 8.1) y revisarlos con el dueño | — | Visto bueno del dueño |
| 2.5 | **Sincronización con el sistema de inventario del local.** Conector aislado en `apps/api/src/modules/inventario-externo`, con una interfaz común para cualquier proveedor. Sincroniza cada N minutos (configurable), empareja por SKU y actualiza precio y stock en **nuestra** MongoDB (la tienda siempre lee de nuestra base y el CRUD del panel se mantiene). **Regla de conflicto (aprobada el 20-dic-2026):** gana el sistema del local, salvo los productos marcados como "manual" en el panel, que la sincronización no toca. El panel muestra los productos sin pareja (de un lado y del otro) y un registro de cada sincronización (inicio, fin, cambios, errores). Si el sistema no responde, la tienda sigue con los últimos datos y el panel avisa. Venta en línea: si la API del sistema lo permite, se le informa cada venta (y cada devolución); si no, se aplica un margen de seguridad de stock configurable (se muestra `stock − margen`). Los cambios de stock que trae la sincronización quedan como movimientos de inventario (4.2) de tipo ajuste, con quién = "sincronización". **Bloqueada** hasta saber qué sistema es y si tiene API. Mientras tanto: la interfaz del conector, el marcador "manual" por producto y un proveedor falso para las pruebas, sin integración real | `feat/inventario-externo` | Con el proveedor falso: emparejamiento por SKU, productos sin pareja, "manual" respetado, caída del proveedor sin efectos en la tienda, registro de cada sincronización y margen de seguridad **Estado:** interfaz, proveedor falso, marca "manual" y pantalla "Sistema local" ✅ #42; integración real bloqueada hasta saber qué sistema es. **Actualización (22-dic-2026): el sistema del local es Bsale**, con SKU al día. Implementación futura, sin lanzar: espera que el dueño entregue el token de la API y diga qué sucursal o bodega abastece la web. El token va solo en variables de entorno (nunca en el repo ni en el chat) y se desarrolla primero contra una cuenta de prueba de Bsale. Partes: **2.5b-1** proveedor Bsale en `inventario-externo` que lee el stock por SKU y sucursal ([API de stock](https://docs.bsale.dev/stocks)), por sondeo y, si Bsale lo activa a pedido, con [webhooks](https://docs.bsale.dev/MX/webhooks/); **2.5b-2** informar cada venta web (y cada devolución) a Bsale para que baje su stock; **23-dic-2026:** por defecto lo baja la boleta, y la sincronización aparta lo pagado sin boleta para no venderlo dos veces; el consumo por venta queda apagado (`BSALE_DESCONTAR_VENTAS`) hasta que el dueño confirme si las boletas de la web rebajan stock; **2.5b-3** (opcional, después) boletas automáticas desde Bsale, que es la 3.5B. Relaciones, sin cambiar esas tareas: si Bsale manda en el stock, las ventas por WhatsApp y teléfono podrían registrarse en Bsale y quizás no haga falta el "pedido manual" pendiente (4.5); y la importación por Excel (2.2) quedaría solo para la carga inicial y como respaldo. Frente que la toma: por decidir. **Actualización (23-dic-2026, pedido por Andres): se usa la API v1 de Bsale con una sola conexión** para stock, listas de precios (normal y, opcional, de oferta) y emisión de boletas, facturas y notas de crédito (3.5B). Proveedor `bsale` preparado en `apps/api/src/modules/inventario-externo/bsale.ts` sobre la interfaz del conector, probado contra respuestas de ejemplo con la forma de la documentación, sin token real (`tests/proveedor-bsale.test.ts`). Lee el stock disponible por SKU de la sucursal de la web y el precio con IVA de la lista normal; informa cada venta pagada como consumo de stock en esa sucursal (2.5b-2); con lista de oferta, la sincronización también pone o quita la oferta. El token va solo en `BSALE_TOKEN` (variable de entorno). Falta del dueño: el token, la sucursal o bodega que abastece la web y cómo se usan las listas normal y de oferta (ver `docs/INVENTARIO-EXTERNO.md`, sección Bsale). PR #113. |

**Decisiones del dueño:** resuelta en dirección (20-dic-2026): la fuente de verdad de precio, stock y SKU es el sistema de inventario del local; el panel manda en fotos, descripciones, familia, compatibilidad y visibilidad, y precio y stock se siguen guardando en nuestra base con su CRUD. **Pendiente:** el nombre del sistema, si tiene API y cómo se accede.

## Fase 3. Compra en línea completa, despacho y boleta

**Objetivo:** que se pueda vender y cobrar en línea cumpliendo con el cliente y con el SII.

| # | Tarea | Rama | Aceptación |
|---|---|---|---|
| 3.1 | Mercado Pago de punta a punta con credenciales TEST: pago aprobado, rechazado y pendiente, webhook repetido (idempotencia), vuelta del cliente sin webhook y pago tardío después de que venció la reserva | `test/mercadopago-e2e` | Matriz de casos documentada y probada; ningún pedido queda pagado y con el stock liberado **Estado (22-dic):** 3.1a matriz en `docs/MERCADOPAGO.md`, 3.1b pruebas y 3.1c reembolsos y contracargos ✅ (hallazgo B10); 3.1d (credenciales TEST) espera staging; 3.1e búsqueda de pagos sin aviso ✅ (#102). Única excepción al criterio: pago tardío sin stock (caso 10), que queda marcado para revisar |
| 3.2 | Vencimiento automático de las reservas de stock (`horasParaPagar`): tarea programada o barrido al consultar, que anula y devuelve el stock. Además, contra el acaparamiento de stock (hallazgo A2): límite propio para crear pedidos, máximo 2 pendientes por IP o correo, tope por línea según el stock y `horasParaPagar` ≤ 24 | `feat/vencer-reservas` | Prueba que adelanta el reloj **Estado:** ✅ #47 (vencimiento genérico por estado y plazo en `packages/shared/src/reservas.ts`, límites contra el acaparamiento). |
| 3.3 | Correos transaccionales con plantilla de marca: pedido recibido, pago confirmado, despachado con seguimiento, entregado y anulado. Versión en texto plano | `feat/correos-pedidos` | Vista previa en desarrollo; prueba con un cartero falso **Estado:** ✅ #50 (`docs/CORREOS.md`; plantillas nuevas se agregan sin tocar las existentes). |
| 3.4 | **Checkout mixto (20-dic-2026).** *Retiro en el local:* pago inmediato con Mercado Pago, como hoy. *Despacho:* el pedido se crea en el estado nuevo `por-cotizar`, sin pago, con la dirección del cliente y el stock reservado por un plazo configurable en el panel. En el panel, quien tenga el permiso nuevo `pedidos.cotizar` (dueño y vendedor) ingresa el costo, la forma de envío y una nota; al guardar, el pedido pasa a `pendiente-pago` ("esperando pago") y el cliente recibe un correo con el total y el mismo enlace privado de hoy para pagar con Mercado Pago. Si no paga a tiempo, vence y libera el stock (3.2). Opción configurable "envío por pagar en destino" (productos ahora, envío al recibir), apagada por defecto. La ficha, el carro y el checkout dicen claramente que el despacho se cotiza y que el cliente recibe el total antes de pagar. El enlace de pago y el texto del correo se pueden copiar desde el panel para mandarlos por WhatsApp. Número de seguimiento con enlace al despachar. Estados nuevos en `packages/shared`, pruebas de pedidos y matriz de la 3.1 actualizadas | `feat/despacho-cotizado` | Pruebas: retiro con pago inmediato; despacho por cotizar → cotizado → pagado; vencimiento sin cotizar y sin pagar libera el stock; vendedor sin `pedidos.cotizar` recibe 403; envío por pagar en destino apagado por defecto **Estado:** ✅ contrato #51 y flujo #55 (correo "Tu cotización de despacho está lista"). La matriz de la 3.1 todavía no existe en el repo: queda para esa tarea con el estado `por-cotizar`. |
| 3.5A | **Documento tributario manual (no bloquea el lanzamiento).** Al quedar pagado, el pedido muestra "Documento pendiente" (boleta, o factura si el cliente la pidió). El vendedor emite el documento en el sistema del local y registra tipo, folio y, opcionalmente, el PDF. El pedido no puede pasar a despachado ni entregado sin documento. Al anular un pedido pagado, el panel exige registrar la nota de crédito. Listado de "documentos pendientes" en el dashboard (4.1). En el checkout, opción "Necesito factura" con RUT (validado con su dígito verificador), razón social, giro y dirección, validados en `packages/shared` | `feat/documentos-manual` | Pruebas: no se despacha sin documento; anular un pagado exige nota de crédito; RUT inválido rechazado en la API y en el checkout **Estado:** ✅ #55; ver `docs/PANEL.md`. Anular un pagado con boleta o factura exige nota de crédito; si aún no se emitió documento, se anula directo (confirmado por el dueño el 20-dic). Al anular un pagado queda "Devolución pendiente" hasta registrar monto y fecha de la devolución en Mercado Pago: contrato #57, registro y dashboard #60. |
| 3.5B | **Documento tributario automático.** Conector de documentos con la misma interfaz por proveedor que la 2.5 (idealmente el mismo módulo si el sistema del local es el mismo): emite boleta o factura al confirmarse el pago y nota de crédito al anular, y la deja en el pedido. **Bloqueada** hasta saber qué sistema es y si tiene API. **22-dic-2026:** el sistema es Bsale; sería la parte opcional 2.5b-3, después de la 2.5b. **23-dic-2026:** usa la misma conexión de la 2.5b (API v1 de Bsale): `emitirDocumento` (boleta código SII 39 o factura 33, por SKU, valores netos con el IVA de la cuenta, número del pedido como `salesId` para no emitir dos veces; el documento baja el stock) y `emitirNotaCredito` (devolución completa del documento) están preparadas y probadas con respuestas de ejemplo, pero todavía no se llaman desde los pedidos: la 3.5A manual sigue vigente. Falta: id del IVA y tipo de la nota de crédito de la cuenta, confirmar con el contador el RUT de consumidor final para las notas de crédito de boletas y probar en la cuenta de prueba de Bsale | `feat/documentos-auto` | Documento emitido en el ambiente de certificación del proveedor |
| 3.6 | Interruptor para volver a "solo cotizar por WhatsApp" desde el panel (`tienda.ventaEnLinea`) verificado en todo el sitio. Además, todos los botones de cotizar y contacto llevan a los números de WhatsApp y teléfono configurados en el panel (sin números escritos en el código) | `test/interruptor-venta` | Prueba de tienda con el interruptor apagado y prueba que recorre los enlaces de WhatsApp y teléfono **Estado:** ✅ #43 (todos los botones de contacto usan los datos del panel). |
| 3.7 | Cuentas de cliente: **decidido (20-dic-2026)**. Clientes normales sin cuenta (compra como invitado con enlace privado, como hoy). Mayoristas con cuenta, en la fase 8B. Los modelos de mayorista y de factura se dejan diseñados en `packages/shared` antes del checkout de esta fase, para no rehacerlo | `feat/modelos-mayoristas` (solo modelos) | Modelos en `packages/shared` con pruebas de validación; el checkout los usa sin construir la fase 8B **Estado:** modelos en `packages/shared` ✅ #46 (`docs/MAYORISTAS.md`). |

**Decisiones del dueño (20-dic-2026):**
- Despacho: resuelta en dirección (el local cotiza cada envío antes de cobrarlo). Pendiente: courier, productos que no se despachan y plazo de respuesta de una cotización.
- Boleta: resuelta en dirección (etapa manual 3.5A para lanzar; 3.5B automática después). Pendiente: nombre del sistema del local, si tiene API y contacto del contador.
- Venta en línea: **se mantiene apagada** (solo el pago web) hasta cerrar 3.1, 3.4 y 3.5A. La venta por WhatsApp y teléfono es el canal actual.
- Webpay: solo Mercado Pago al lanzar (recomendación vigente).

## Fase 4. Panel del dueño para operar el negocio

**Objetivo:** recuperar en MERN, con datos reales, lo que el dueño necesita del panel demo antiguo de `main`.

| # | Tarea | Rama | Aceptación |
|---|---|---|---|
| 4.1 | Dashboard: ventas del día, semana y mes; pedidos por estado (incluidos los `por-cotizar`); productos con poco stock; solicitudes sin responder; documentos tributarios pendientes (3.5A); chats "listos para comprar" (Fase 5) | `feat/panel-dashboard` | Cifras que cuadran con los pedidos de prueba **Estado:** ✅ #60 (el resumen es la entrada del panel; montos solo para quien tiene `pedidos.anular`, es decir el dueño: aprobado por el dueño el 20-dic). |
| 4.2 | Inventario con movimientos: entrada, merma, ajuste y venta, con motivo, usuario y fecha; alerta de stock mínimo | `feat/panel-inventario` | Historial por producto; el stock nunca queda negativo. **Estado:** ✅ PR #36 |
| 4.3 | Usuarios del panel: varios usuarios, roles (dueño y vendedor), cambio de clave, recuperación de clave por correo y registro de quién cambió qué. Permisos en una sola lista por rol (`packages/shared/src/permisos.ts`); anular pedidos y movimientos de inventario solo para el dueño | `feat/panel-usuarios` | Un vendedor no puede editar precios ni contenido del sitio. **Estado:** ✅ PR #32 |
| 4.4 | Clientes y mayoristas: lista que se arma con los pedidos y las solicitudes, y exportación a Excel (confirmada sin cambios el 21-dic-2026; próxima tanda) | `feat/panel-clientes` | Exporta sin datos de otros módulos. **Estado:** ✅ #105 (frente A). Solo la ve el dueño (`clientes.ver`) |
| 4.5 | Ventas en el local (POS) y campañas: **solo si el dueño las pide** para esta versión. Relacionada: decisión pendiente del dueño sobre el "pedido manual" (ventas por WhatsApp y teléfono registradas en el panel; ver el documento de decisiones) | — | Decisión registrada |
| 4.6 | **Nueva (21-dic-2026).** Familias del catálogo: crear familias desde el panel y borrar solo las que no tengan productos (la API responde 409 si tienen) | `feat/panel-familias` | Prueba: crear, borrar una vacía, no poder borrar una con productos; la tienda la muestra sin redeploy (caché invalidada). **Estado:** ✅ #106 (frente A). Las tres familias de origen no se borran |
| 4.7 | **Nueva (21-dic-2026).** Fotos sin uso: listar las fotos que ningún producto ni moto usa y borrarlas con una limpieza manual desde el panel, **solo dueño** (permiso propio), con vista previa de lo que se va a borrar y registro en la auditoría. Nunca automático | `feat/panel-fotos-huerfanas` | Prueba: una foto en uso nunca aparece ni se borra; vendedor recibe 403. **Estado:** ✅ #128 (frente A) |
| 4.8 | **Nueva (21-dic-2026).** Solicitudes: archivar y borrar (spam y pedidos de eliminación de datos personales, Ley 21.719), con registro en la auditoría de quién lo hizo y cuándo, sin guardar el contenido borrado | `feat/panel-solicitudes-borrar` | Prueba: archivada no aparece en la lista por defecto; borrada no queda en la base y sí el registro de auditoría. **Estado:** ✅ #104 (frente A). Archiva quien atiende; borra solo el dueño |
| 4.10 | **Nueva (22-dic-2026, pedido por Andres).** Testimonios reales de clientes: formulario en la tienda (`/testimonio`, sin correo ni teléfono, con nota de 1 a 5 y permiso para publicar), filtro automático que marca groserías, gestos, enlaces, datos de contacto, gritos y relleno, y aprobación en el panel (solo dueño, permiso `testimonios.gestionar`). La portada muestra solo los aprobados y, mientras no haya ninguno, los de ejemplo de Sitio → Testimonios | `claude/project-thread-t0scjl` | Pruebas: nada se publica sin aprobar; aprobar uno marcado exige confirmar; vendedor recibe 403; la portada vuelve a los de ejemplo si se sacan los aprobados. **Estado:** ✅ #108 (frente A), por revisar |
| 4.11 | **Nueva (24-dic-2026, pedido del dueño por Andres).** SKU en todo el panel: verlo en la lista, la ficha, el inventario, los pedidos y sus correos; escribirlo al crear; buscar por él; filtro "Sin SKU"; y que no se pueda repetir (índice único en `productos.sku`) | `claude/sku-en-todo-el-panel` | Dos productos vigentes nunca quedan con el mismo SKU, ni con dos guardados a la vez; el Excel sigue pudiendo intercambiarlos. **Estado:** ✅ #131 (frente A, por revisar) |
| 4.12 | **Nueva (26-dic-2026).** Datos personales: ver, entregar en Excel y borrar o anonimizar lo que la tienda guarda de una persona, solo el dueño; plazo de conservación de solicitudes (`SOLICITUDES_CONSERVAR_MESES`, 12 meses por defecto) | `modules/clientes` | Un pedido pagado no se borra; en el registro queda qué se borró, nunca de quién **Estado:** ✅ #151. Solicitudes: 12 meses (26-dic, Andres). Falta el plazo tributario de los pedidos pagados. |
| 4.13 | **Nueva (26-dic-2026, pedido por Andres).** Estadísticas en el panel, como ítem del menú con submenú: visitas y usuarios en línea, productos más vistos, buscados y preguntados, ventas, asistente (iniciados, al vendedor, compras) y zonas calientes; por día, semana o mes, con Excel | `claude/project-thread-oar4ot` | Las ventas cuadran con el Resumen; sin aceptar el aviso no se mide nada; el vendedor no ve montos. Ver `docs/ESTADISTICAS.md`. **Estado:** ✅ #161. Falta probarlo en staging. Las visitas del equipo no cuentan ✅ #162. |

## Fase 5. Asistente de atención (sin IA)

**Objetivo (cambiado el 20-dic-2026):** un asistente guiado en la tienda, **sin modelo de IA, sin costo por uso y sin claves de terceros**, que responda con datos reales (catálogo, stock, precio, contenido del sitio), detecte la intención de compra y derive a WhatsApp con un mensaje ya armado. Diseño en `docs/CHATBOT.md`.

| # | Tarea | Rama | Aceptación |
|---|---|---|---|
| 5.1 | Diseño del asistente guiado (reescrito el 20-dic-2026 sin IA). Se entrega para aprobación | `docs/chatbot` | Aprobado por el equipo |
| 5.2 | Motor de respuestas en la API: botones (buscar repuesto por moto, ver motos, despacho y retiro, horarios y ubicación, hablar con un vendedor); texto libre con el buscador del catálogo y el buscador por moto que ya existen (la misma lógica que las herramientas del MCP), tolerancia a errores de tipeo y sinónimos básicos editables en el panel; preguntas frecuentes respondidas con el contenido del sitio (`GET /v1/sitio`), sin textos fijos en el código | `feat/asistente-api` | Responde con tarjetas de producto con precio y stock reales; pruebas con errores de tipeo y sinónimos **Estado:** ✅ #54 (el asistente queda apagado hasta la 5.5). |
| 5.3 | Puntaje de intención de compra según las acciones del cliente (preguntar stock o despacho, ver una ficha, agregar al carro, pedir cotización, dejar nombre y teléfono), con pesos y umbral configurables en el panel. Sobre el umbral, ofrece seguir por WhatsApp con un mensaje armado (lo que busca, productos vistos y su moto) y pide nombre y teléfono con consentimiento | `feat/asistente-api` | Pruebas del puntaje y del mensaje de WhatsApp **Estado:** ✅ #54. |
| 5.4 | Widget en la tienda: se carga solo al abrirlo, accesible, y suma menos de 30 kB | `feat/asistente-widget` | Medido en el build; revisión con teclado **Estado:** ✅ #61 (chunk de 4,7 kB gzip, fuera del JS inicial). |
| 5.5 | Panel: cada conversación se guarda como solicitud de tipo "chat", con su puntaje y la etiqueta "consulta" o "lista para comprar", visible para dueño y vendedor; listado de preguntas sin respuesta para mejorar las preguntas frecuentes y los sinónimos | `feat/asistente-panel` | Visible para ambos roles; aviso de privacidad (Ley 21.719) **Estado:** ✅ #59 (permiso nuevo `asistente.configurar`, solo dueño). Preguntas sin respuesta: el vendedor las ve y las marca, solo el dueño las convierte en pregunta frecuente (aprobado por el dueño el 20-dic). |
| 5.6 | Conjunto de 30 preguntas reales de clientes con la respuesta esperada y prueba automática que las corre | `test/asistente-evaluacion` | Al menos 80 % resueltas sin derivar, el resto deriva bien a WhatsApp **Estado:** 🟨 borrador de 30 preguntas sin datos personales en #54 (86,7 % sin derivar); ampliado el 26-dic con más de 100 preguntas frecuentes y 217 mensajes de prueba, también inventados; faltan las preguntas reales de los vendedores. |

**Pendiente del dueño:** horario de atención humana y número de WhatsApp al que se deriva.

**Modo con IA (9.3):** adelantado el 26-dic-2026 como segundo modo que el dueño enciende en el panel. Ver `docs/ASISTENTE-IA.md`.

## Fase 6. Calidad

| # | Tarea | Rama | Aceptación |
|---|---|---|---|
| 6.1 | Seguridad de la API: `npm audit` sin altas ni críticas; revisión de CORS, CSRF, cookies (`Secure`, `SameSite`), rotación de la sesión, validación real del tipo de archivo en las fotos y tope de píxeles menor a 10000 × 10000 (RAM de `sharp`), token `?t=` fuera de los logs, límites detrás del proxy (`TRUST_PROXY`) y que ningún error filtre datos internos. Hallazgos altos A1 (1.8, #30) y A2 (3.2, #47) ya corregidos; I4 (mapa) adelantado: solo embeds de Google Maps, validado en `packages/shared` y la API, iframe con `sandbox` (#64, 20-dic) | `fix/seguridad-api` | Informe con hallazgos y su corrección. Hallazgos ya entregados en `docs/AUDITORIA-SEGURIDAD.md` (19-dic-2026); se corrigen en PRs separados **Estado (21-dic):** altos A1 ✅ #30 y A2 ✅ #47; medios M1, M2, M3, M5, M6, M7 y M10 ✅ #71 (M4 en 6.2; M8 y M9 van con el corte 8.6); I4 ✅ #64. Bajos ✅ #95 (B1, B2, B4, B5, B6, B8, B9, B11; B3 ya estaba en #71, B7 en #77 y B10 queda en la 3.1c). Nueva variable de producción `IP_HASH_SECRET`. Segunda revisión (24-dic, #133): dos fallas corregidas, el stock de los despachos por cotizar volvía a la venta al sincronizar con el sistema del local, y anular desde el panel podía pisar un pago que entraba en ese momento. `npm audit --omit=dev` sin vulnerabilidades. Tercera revisión (28-dic): modo con IA del asistente, siete hallazgos corregidos (`docs/AUDITORIA-SEGURIDAD.md`). |
| 6.2 | Seguridad de la tienda: Content-Security-Policy y cabeceras en `.htaccess` y nginx | `fix/seguridad-web` | securityheaders.com en A **Estado:** ✅ #73 (cabeceras en nginx y `.htaccess`, CSP en Report-Only; pasarla a obligatoria tras un recorrido en producción con la consola abierta, ver `DESPLIEGUE.md` 5.1). |
| 6.3 | Rendimiento: dividir el bundle de 576 kB (rutas y librerías pesadas aparte), imágenes con `srcset`, `loading="lazy"` y precarga de la imagen del hero, y caché en la API (`/v1/catalogo`) | `perf/web` | Criterio principal: Lighthouse móvil ≥ 90 en rendimiento para inicio, catálogo y ficha. Además, JS inicial ≤ 150 kB gzip en cada ruta pública, controlado en el CI (decidido por el dueño el 19-dic; no se optimiza el bundle por debajo de eso salvo que Lighthouse lo pida). **Estado:** auditoría ✅ #34 (`docs/AUDITORIA-RENDIMIENTO.md`); T1 hero ✅ #37, T2 imágenes ✅ #38, T3 fuentes ✅ #39; T5 arranque y control de tamaño en CI ✅ #44; T4 caché (invalidada en cada escritura) y T7 índices ✅ #62. Ruta más pesada: 149,0 kB gzip tras el widget (#61). A pedido del dueño (20-dic) se bajó de 140: T6 zod fuera del JS inicial ✅ #65 (149,3 → 120,0 kB; `tamano-js` falla si zod vuelve). T8 (hidratación) solo si Lighthouse baja de 90 Medido con 2.567 productos (24-dic, #137): 90 o más en celular y computador. |
| 6.4 | Accesibilidad WCAG 2.1 AA: contraste, foco visible, navegación con teclado, etiquetas de formularios, textos alternativos | `fix/accesibilidad` | Lighthouse ≥ 95 en accesibilidad y revisión con teclado. **Estado:** auditoría ✅ #35 (`docs/AUDITORIA-ACCESIBILIDAD.md`); rojo de marca #d41a23 aprobado por el dueño (✅ #40); tareas 2, 3, 4 y 6 ✅ #48; formularios, reserva y motos ✅ #53; panel (tarea 7) ✅ #74: 0 violaciones de axe en 11 pantallas, escritorio y móvil. |
| 6.5 | Pruebas de punta a punta con Playwright contra Docker: compra completa con pago simulado, formularios, panel (crear, editar y ocultar) y chat | `test/e2e` | Corren en el CI **Estado:** ✅ #75 (6 pruebas en `e2e/`, job "Pruebas de punta a punta" en el CI; falta decidir si pasa a check obligatorio). **26-dic-2026:** 27 pruebas, también en tamaño celular (#154). |
| 6.6 | Observabilidad: errores de la API y de la tienda en Sentry (o similar), logs con un id por solicitud, manejo de `unhandledRejection` y `uncaughtException`, y alerta si `/salud` falla | `chore/observabilidad` | Un error de prueba llega a la herramienta y avisa **Estado:** ✅ #77 preparado sin herramienta externa (id por solicitud `X-Request-Id`, `reportarError` con un enganche para conectar Sentry u otra, errores de la tienda a `/v1/errores-cliente`, manejo de errores del proceso, workflow `salud.yml`; ver `docs/OBSERVABILIDAD.md`). **Decidido (22-dic-2026):** Sentry, plan gratis, sin datos personales y solo en producción y staging. **Conectado en el código** (`lib/sentry.ts`, PR de Sentry): se enciende con `ERRORES_DSN` en hPanel. Falta crear el proyecto en Sentry, cargar el DSN, la prueba de aceptación y definir la variable `URL_SALUD`. |

## Fase 7. Legal, analítica y presencia

| # | Tarea | Rama | Aceptación |
|---|---|---|---|
| 7.1 | Razón social y RUT en el pie, términos, privacidad y cambios y devoluciones, alineados con la Ley 19.496 del Consumidor (información de precios, garantía legal y retracto en compras a distancia) y con la normativa de datos personales (la política cita la Ley 21.719: confirmar su vigencia y obligaciones). **Revisión de un abogado** | `docs/legales` | Visto bueno del abogado. **Para la revisión:** propuesta del párrafo "Despacho y retiro" adaptado al checkout mixto en `docs/PROPUESTA-TERMINOS-DESPACHO.md` (20-dic; el texto publicado no se cambió) |
| 7.2 | Aviso de cookies con consentimiento real: nada de analítica antes de aceptar | `feat/cookies` | Prueba de que no se carga nada sin aceptar **Estado:** ✅ #52. Mapa de Google solo con un clic ✅ #61. El aviso se mantiene como está (26-dic, Andres): pronto se conecta Google Analytics. |
| 7.3 | Analítica: GA4 o Plausible conectado en `src/lib/analytics.ts` (lo dejó la 7.2: punto único que no hace nada sin consentimiento; solo falta `usarHerramienta(...)`), con eventos de embudo (ver producto, agregar al carro, iniciar pago, compra, cotizar por WhatsApp, abrir el chat) | `feat/analitica` | Eventos visibles en la herramienta **Estado:** 🟨 programada con Google Analytics 4 (elegido por Andres, 24-dic-2026) en #136. El ID se pega en Panel → Configuración, sin compilar (26-dic). Falta crear la cuenta y la prueba de aceptación en staging (`docs/ANALITICA.md`). |
| 7.4 | Google Search Console y Bing Webmaster con el sitemap, perfil de Google Business del local y Merchant Center (opcional) | — | Propiedades verificadas |

## Fase 8. Infraestructura y salida a producción

| # | Tarea | Rama | Aceptación |
|---|---|---|---|
| 8.1 | Ambiente de staging (`staging.motos360.cl` y `api-staging.motos360.cl`) con su propia base, credenciales TEST de Mercado Pago y `noindex` | `chore/staging` | El dueño revisa el sitio en staging **Estado:** 🟨 configuración y guía ✅ #49 (`docs/STAGING.md`); falta crear el ambiente. |
| 8.2 | Decidir el hosting de la API: Hostinger Node (según `DESPLIEGUE.md`) o una alternativa (Render, Railway, VPS). Comparar costo, arranque en frío, logs y escalado | `docs/hosting` | Decisión registrada **Estado:** ✅ resuelta el 21-dic-2026: la API va en Hostinger Node.js (el plan del dueño lo soporta), según `DESPLIEGUE.md`. 8.3, 8.5 y 6.6 se preparan para ese hosting |
| 8.3 | Respaldos de MongoDB: `mongodump` programado con GitHub Actions hacia un almacenamiento externo, con 30 días de retención, y prueba de restauración. No dependen de Atlas ni de Hostinger (decidido el 22-dic-2026) | `chore/respaldos` | Restauración probada en staging **Estado:** ✅ #78 scripts de respaldo y restauración con conteos, probados en local (`docs/RESPALDOS.md`). Almacenamiento elegido el 23-dic-2026: Google Drive de la cuenta original (la de Hostinger). **Workflow listo** (`.github/workflows/respaldo.yml`: diario, cifrado con `rclone crypt` a Google Drive, 30 días, prueba de restauración los lunes; probado en local con `scripts/probar-respaldo-externo.sh`). Falta cargar los secretos, la primera corrida y probar la restauración en staging. |
| 8.4 | Correo del dominio: SPF, DKIM y DMARC para que los correos no lleguen a spam | — | mail-tester.com ≥ 9/10 |
| 8.5 | Despliegue automático: al hacer merge a `main`, se publica en producción con aprobación manual en GitHub Environments | `chore/cd` | Primer despliegue con aprobación **Estado:** preparado en #79 (`deploy.yml` solo desde `main`, con aprobación por environment y vuelta atrás si `/salud` falla; `DESPLIEGUE.md` sección 7). Sin ejecutar: faltan environments, secrets y el sí del dueño. |
| 8.6 | Plan de corte del sitio estático (`chore/deploy-hostinger`) al MERN: migración con `migrar-hostinger` (primero `--probar`), redirecciones 301 de URLs antiguas, ventana de baja venta y plan para volver atrás en menos de 15 minutos | `docs/corte` | Plan aprobado. **El corte se ejecuta solo con un "sí" explícito** **Estado:** preparado en `docs/PLAN-CORTE.md` (22-dic): mismas URL públicas salvo `/catalog/` y `/api/*.php` (301 y 410 en `.htaccess` y nginx, probados contra 777 URL), `migrar-hostinger` en seco por defecto y compatible con el Excel de productos (`--completar`, §4.1; probado en base local con las ediciones reales el 23-dic), vuelta atrás con `rsync` del respaldo. Ensayo completo en local el 24-dic (carga, publicación y vuelta atrás; §4.2 y §9.5). Sin ejecutar: falta el ensayo en staging y que el dueño fije fecha y responda las decisiones de la sección 1. Fichas creadas en el panel después de publicar: abren desde su enlace directo con `ficha.php` (24-dic, #134). El build ya no guarda una página con el contenido de otra cuando la máquina va lenta (24-dic, #138). **26-dic-2026:** segundo ensayo con las fotos del dueño y 1.266 URL (#156); compras simultáneas y caídas de la API sin perder stock (#153). Falta repetir la carga en staging. |
| 8.7 | Checklist de salida: dominio y SSL, variables de producción (`COOKIE_SECURE=true`, `CORS_ORIGINS`, `TRUST_PROXY`, credenciales `APP_USR` de Mercado Pago), compra real de bajo monto con reembolso, formularios, correos, sitemap y `/salud` | — | Todo marcado; merge de `integracion` a `main` con "sí" |

## Fase 8B. Mayoristas en línea

**Objetivo:** que los mayoristas aprobados compren en línea con sus precios y condiciones. Va después del lanzamiento y antes de la Fase 9. Los modelos se dejan diseñados en `packages/shared` desde la 3.7.

| # | Tarea | Rama | Aceptación |
|---|---|---|---|
| 8B.1 | El formulario `/mayoristas` crea una solicitud; el dueño la aprueba en el panel y eso crea la cuenta con RUT, razón social, giro y condiciones | `feat/mayoristas-cuentas` | Prueba de aprobación |
| 8B.2 | Ingreso con enlace mágico al correo, sin contraseña, con sesión separada de la del panel | `feat/mayoristas-acceso` | Pruebas de enlace de un solo uso, vencimiento y separación de sesiones |
| 8B.3 | Precios mayoristas según una regla configurable: porcentaje sobre el precio normal o lista propia (preferir la del sistema de inventario si la tiene, 2.5). Compra mínima configurable | `feat/mayoristas-precios` | Pruebas de cada regla |
| 8B.4 | Pedidos de mayorista siempre con factura (campos de la 3.5A) y forma de pago configurable por cliente | `feat/mayoristas-pedidos` | Pruebas de checkout mayorista |
| 8B.5 | Los precios mayoristas nunca se exponen en las rutas públicas, en el prerender ni en el MCP | `test/mayoristas-privacidad` | Pruebas que lo verifican en cada canal |

**Pendiente del dueño:** regla de precio mayorista, compra mínima, forma de pago y si compran solos o con un vendedor.

## Fase 9. Después del lanzamiento

- Dos semanas de seguimiento: errores, pagos fallidos, consultas del chat sin respuesta y velocidad.
- Reunión con el dueño para priorizar mejoras: ventas del local, campañas, Webpay.
- Modo con IA del asistente, además del guiado, con tope de gasto (`docs/ASISTENTE-IA.md`). **Estado:** 🟨 construido el 26-dic-2026; falta probarlo con un proveedor y un Atlas reales, y actualizar la política de privacidad.
- Revisión mensual de dependencias y respaldos.

---

## Anexo A. Ramas para borrar (tarea 1.4)

Revisadas el 19-dic-2026 con `git rev-list` y `git cherry` contra `integracion`. **No se ha borrado ninguna: se borran solo con un "sí".**

Sin ningún commit fuera de `integracion` (21):
`claude/project-thread-ckxyu3`, `claude/project-thread-w7tpyk`, `fase-3/revision`, `fase-4/bodega`, `fase-4/boton-admin-demo`, `fase-4/buscador-bajo-hero-celular`, `fase-4/deploy`, `fase-4/diseno`, `fase-4/hero-buscador-izquierda`, `fase-4/hero-video-texto`, `fase-4/logo`, `fase-4/logo-nuevo`, `fase-4/paleta-logo`, `fase-4/panel-precios`, `fase-4/pulido`, `fase-4/video-hero`, `fase-4/video-hero-hd`, `fase-4/vista-previa`, `fase-4/whatsapp-dos-numeros`, `feat/flujos`, `refactor/ui-y-home`.

Con un solo commit fuera, que es un merge sin cambios de código (2):
`fix/criticos` (merge del PR #3), `refactor/datos-y-ficha` (merge del PR #2).

Después de cerrar la 1.2 (1): `claude/project-thread-rpsr7o`.

No se borran: `main`, `integracion`, `chore/deploy-hostinger`.

---

## Anexo B. Protección de ramas (tarea 1.5)

Lo activa el dueño del repo en GitHub → Settings → Rules → Rulesets → New branch ruleset (o Settings → Branches → Add rule):
1. **Target:** `main` y `chore/deploy-hostinger` (y, recomendado, `integracion`).
2. Activar **Restrict deletions** y **Block force pushes**.
3. Activar **Require a pull request before merging** (1 aprobación en `main` y `chore/deploy-hostinger`).
4. Activar **Require status checks to pass** y elegir el check **"Lint, pruebas y build"** del CI; marcar **Require branches to be up to date**.
5. En `chore/deploy-hostinger`, opcional: **Restrict updates** para que solo el dueño pueda actualizarla hasta el corte (8.6).

## Anexo C. Bitácora de sesiones

### 19-dic-2026
- **Hecho:** plan verificado y en el repo (#23); CI (#24); SEO y WebMCP portados (#25); plantilla de PR, `.nvmrc` y CONTRIBUTING (#26); `MP_WEBHOOK_SECRET` obligatorio en producción (#27); mongoose 9 sin vulnerabilidades críticas (#28); auditoría de seguridad (`docs/AUDITORIA-SEGURIDAD.md`); lista de ramas para borrar (Anexo A); documento de decisiones con el dueño.
- **En curso:** 1.4 (esperando el sí para borrar ramas), 1.5 (la activa el dueño del repo).
- **Siguiente:** 1.8 (pago simulado, hallazgo alto), luego fases 2 y 3 según las decisiones del dueño.

### 19 y 20-dic-2026 (segunda sesión)
- **Hecho:** 1.8 pago simulado seguro por defecto (#30); comentario de solo desarrollo en docker-compose (#31); 4.3 usuarios y roles (#32); 5.1 diseño del chatbot (#33, reescrito sin IA el 20-dic); auditorías de rendimiento (#34) y accesibilidad (#35).
- **Hecho también:** 4.2 inventario (#36); 6.3 T1 hero sin motion (#37), T2 imágenes (#38), T3 fuentes y CSS (#39).
- **En curso:** rojo de marca (#40).
- **Bloqueos y decisiones:** borrado de ramas esperando que el ruleset de protección quede activo; 2.5 y 3.5B esperan el nombre del sistema del local y su API; courier y detalles de despacho. Criterio del bundle de la 6.3 decidido: ≤ 150 kB gzip más Lighthouse ≥ 90.
- **Plan ajustado (20-dic-2026):** 2.5 sincronización con el sistema del local (precio y stock siguen en nuestra base; gana el sistema salvo productos "manual"); 2.2 de menor prioridad; 3.4 checkout mixto con despacho cotizado; 3.5 en dos etapas; 3.7 cuentas solo para mayoristas; Fase 5 sin IA; nueva Fase 8B Mayoristas en línea.

---

## Formato de los informes del orquestador

Al cerrar cada sesión de trabajo:
1. **Hecho:** tareas cerradas, con el enlace a cada PR.
2. **En curso:** qué falta y para cuándo.
3. **Bloqueos y decisiones:** qué se necesita del equipo o del dueño, con opciones y una recomendación.
4. **Riesgos nuevos**, si aparecieron.
