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
- Un pedido sin pagar retiene stock 2 horas y se permiten 20 por hora por IP: alguien podría dejar sin stock productos escasos (3.2 y 6.1).
- El token privado del pedido (`?t=`) queda escrito en los logs de acceso (6.1).
- La API no maneja `unhandledRejection` ni `uncaughtException` (6.6).
- La política de privacidad cita la Ley 21.719 (datos personales, vigencia diciembre 2026): el abogado debe revisarla (7.1).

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
| 1.8 | Pago simulado seguro por defecto (hallazgo A1 de `docs/AUDITORIA-SEGURIDAD.md`): solo con `PAGO_SIMULADO=true` explícito y `NODE_ENV` `development` o `test`, nunca con `production`; sin `NODE_ENV` la API funciona como `production`; venta en línea encendida sin `MP_ACCESS_TOKEN` → `POST /v1/pedidos` responde 503 y el arranque deja un error en el log; `/simulado` exige `?t=`; la API registra qué pasarela quedó activa. docker-compose usa `NODE_ENV=development` + `PAGO_SIMULADO=true` | `fix/pago-simulado` | `apps/api/tests/pago-simulado.test.ts` cubre cada caso | 🟨 PR abierto |

## Fase 2. Datos reales y carga masiva

**Objetivo:** que la tienda muestre información real del negocio y que el dueño pueda mantenerla sin el equipo técnico.

| # | Tarea | Rama | Aceptación |
|---|---|---|---|
| 2.1 | Recolectar con el dueño todo lo de `docs/DATOS-POR-CONFIRMAR.md`: contacto, condiciones, motos, precios, stock, testimonios, foto del local, video | — | Documento completo; sin marcas `CONFIRMAR` en el código |
| 2.2 | Importar y exportar el catálogo en Excel o CSV desde el panel: precio, oferta, stock, SKU y visibilidad por SKU, con vista previa de cambios y reporte de errores antes de aplicar | `feat/panel-importar-excel` | Prueba con un archivo de 160 filas que incluya filas con errores; nada se aplica sin confirmar |
| 2.3 | Compatibilidad repuesto-moto: el modelo (marca, modelo, años) y el filtro `?moto=` de la tienda ya existen. Falta sumar cilindrada, edición masiva en el panel y en la importación, filtro en la API (`/v1/catalogo?moto=`) y cargar los datos | `feat/compatibilidad-motos` | El buscador del inicio devuelve solo repuestos compatibles; pruebas de API y tienda |
| 2.4 | Cargar los datos reales en la base de staging (Fase 8.1) y revisarlos con el dueño | — | Visto bueno del dueño |

**Decisiones del dueño:** fuente de verdad de precios y stock (¿un Excel interno o un sistema de bodega?) y cada cuánto se actualizan.

## Fase 3. Compra en línea completa, despacho y boleta

**Objetivo:** que se pueda vender y cobrar en línea cumpliendo con el cliente y con el SII.

| # | Tarea | Rama | Aceptación |
|---|---|---|---|
| 3.1 | Mercado Pago de punta a punta con credenciales TEST: pago aprobado, rechazado y pendiente, webhook repetido (idempotencia), vuelta del cliente sin webhook y pago tardío después de que venció la reserva | `test/mercadopago-e2e` | Matriz de casos documentada y probada; ningún pedido queda pagado y con el stock liberado |
| 3.2 | Vencimiento automático de las reservas de stock (`horasParaPagar`): tarea programada o barrido al consultar, que anula y devuelve el stock. Además, contra el acaparamiento de stock (hallazgo A2): límite propio para crear pedidos, máximo 2 pendientes por IP o correo, tope por línea según el stock y `horasParaPagar` ≤ 24 | `feat/vencer-reservas` | Prueba que adelanta el reloj |
| 3.3 | Correos transaccionales con plantilla de marca: pedido recibido, pago confirmado, despachado con seguimiento, entregado y anulado. Versión en texto plano | `feat/correos-pedidos` | Vista previa en desarrollo; prueba con un cartero falso |
| 3.4 | Despacho: tarifas por región o por courier (Starken, Chilexpress, Blue Express, según decida el dueño), peso o volumen si aplica, y número de seguimiento con enlace | `feat/despacho` | El checkout calcula el costo según las reglas aprobadas |
| 3.5 | Boleta electrónica: integrar un proveedor autorizado por el SII (por ejemplo Bsale, OpenFactura o LibreDTE, a decidir). Se emite al confirmar el pago, se envía al cliente y queda en el pedido. Factura para mayoristas con RUT | `feat/boleta-electronica` | Boleta emitida en el ambiente de certificación del proveedor |
| 3.6 | Interruptor para volver a "solo cotizar por WhatsApp" desde el panel (`tienda.ventaEnLinea`) verificado en todo el sitio | `test/interruptor-venta` | Prueba de tienda con el interruptor apagado |
| 3.7 | Decidir sobre cuentas de cliente. Hoy el seguimiento es por enlace privado; opcionalmente, "Mis pedidos" con acceso por enlace mágico al correo | `feat/cuentas-cliente` (si se aprueba) | Decisión registrada aquí |

**Decisiones del dueño:** proveedor de boleta, courier y tarifas, si se agrega Webpay (Transbank) además de Mercado Pago, y política de retiro en el local.

## Fase 4. Panel del dueño para operar el negocio

**Objetivo:** recuperar en MERN, con datos reales, lo que el dueño necesita del panel demo antiguo de `main`.

| # | Tarea | Rama | Aceptación |
|---|---|---|---|
| 4.1 | Dashboard: ventas del día, semana y mes; pedidos por estado; productos con poco stock; solicitudes sin responder | `feat/panel-dashboard` | Cifras que cuadran con los pedidos de prueba |
| 4.2 | Inventario con movimientos: entrada, merma, ajuste y venta, con motivo, usuario y fecha; alerta de stock mínimo | `feat/panel-inventario` | Historial por producto; el stock nunca queda negativo |
| 4.3 | Usuarios del panel: varios usuarios, roles (dueño y vendedor), cambio de clave, recuperación de clave por correo y registro de quién cambió qué | `feat/panel-usuarios` | Un vendedor no puede editar precios ni contenido del sitio |
| 4.4 | Clientes y mayoristas: lista que se arma con los pedidos y las solicitudes, y exportación a Excel | `feat/panel-clientes` | Exporta sin datos de otros módulos |
| 4.5 | Ventas en el local (POS) y campañas: **solo si el dueño las pide** para esta versión | — | Decisión registrada |

## Fase 5. Chatbot de atención

**Objetivo:** un asistente en la tienda que responda sobre productos, motos, stock, precios, despacho y horarios con datos reales, y derive a WhatsApp cuando haga falta.

| # | Tarea | Rama | Aceptación |
|---|---|---|---|
| 5.1 | Diseño: alcance (qué responde y qué no), tono, proveedor de modelo y costo mensual estimado. Se entrega para aprobación | `docs/chatbot` | Aprobado por el equipo |
| 5.2 | API: `POST /v1/chat` con respuesta en streaming, que reutiliza las herramientas del servidor MCP (`buscar_productos`, `ver_producto`, `listar_motos`, `datos_contacto`) más `estado_pedido` (con número y enlace privado) | `feat/chat-api` | Nunca inventa precios ni stock: todo dato sale de una herramienta |
| 5.3 | Límites: por IP y sesión, largo de mensaje, tope de gasto diario, protección contra instrucciones inyectadas y la clave del proveedor solo en el servidor | `feat/chat-api` | Pruebas de abuso en verde |
| 5.4 | Widget en la tienda: burbuja, historial de la sesión, tarjetas de producto con enlace, botón "Hablar por WhatsApp" con el resumen de la conversación, accesible y liviano (se carga solo al abrirlo) | `feat/chat-widget` | No suma más de 30 kB al bundle inicial |
| 5.5 | Panel: conversaciones guardadas (con aviso de privacidad), interruptor para encender o apagar el chat y preguntas sin respuesta para mejorar | `feat/chat-panel` | Visible para el rol dueño |
| 5.6 | Conjunto de 30 preguntas reales de clientes con la respuesta esperada, y prueba automática que las corre | `test/chat-evaluacion` | Al menos 90 % correctas antes de publicar |

## Fase 6. Calidad

| # | Tarea | Rama | Aceptación |
|---|---|---|---|
| 6.1 | Seguridad de la API: `npm audit` sin altas ni críticas; revisión de CORS, CSRF, cookies (`Secure`, `SameSite`), rotación de la sesión, validación real del tipo de archivo en las fotos y tope de píxeles menor a 10000 × 10000 (RAM de `sharp`), token `?t=` fuera de los logs, límites detrás del proxy (`TRUST_PROXY`) y que ningún error filtre datos internos | `fix/seguridad-api` | Informe con hallazgos y su corrección. Hallazgos ya entregados en `docs/AUDITORIA-SEGURIDAD.md` (19-dic-2026); se corrigen en PRs separados |
| 6.2 | Seguridad de la tienda: Content-Security-Policy y cabeceras en `.htaccess` y nginx | `fix/seguridad-web` | securityheaders.com en A |
| 6.3 | Rendimiento: dividir el bundle de 576 kB (rutas y librerías pesadas aparte), imágenes con `srcset`, `loading="lazy"` y precarga de la imagen del hero, y caché en la API (`/v1/catalogo`) | `perf/web` | Lighthouse móvil ≥ 90 en rendimiento para inicio, catálogo y ficha; bundle inicial < 250 kB |
| 6.4 | Accesibilidad WCAG 2.1 AA: contraste, foco visible, navegación con teclado, etiquetas de formularios, textos alternativos | `fix/accesibilidad` | Lighthouse ≥ 95 en accesibilidad y revisión con teclado |
| 6.5 | Pruebas de punta a punta con Playwright contra Docker: compra completa con pago simulado, formularios, panel (crear, editar y ocultar) y chat | `test/e2e` | Corren en el CI |
| 6.6 | Observabilidad: errores de la API y de la tienda en Sentry (o similar), logs con un id por solicitud, manejo de `unhandledRejection` y `uncaughtException`, y alerta si `/salud` falla | `chore/observabilidad` | Un error de prueba llega a la herramienta y avisa |

## Fase 7. Legal, analítica y presencia

| # | Tarea | Rama | Aceptación |
|---|---|---|---|
| 7.1 | Razón social y RUT en el pie, términos, privacidad y cambios y devoluciones, alineados con la Ley 19.496 del Consumidor (información de precios, garantía legal y retracto en compras a distancia) y con la normativa de datos personales (la política cita la Ley 21.719: confirmar su vigencia y obligaciones). **Revisión de un abogado** | `docs/legales` | Visto bueno del abogado |
| 7.2 | Aviso de cookies con consentimiento real: nada de analítica antes de aceptar | `feat/cookies` | Prueba de que no se carga nada sin aceptar |
| 7.3 | Analítica: GA4 o Plausible conectado a un módulo nuevo `src/lib/analytics.ts` (hoy no existe), con eventos de embudo (ver producto, agregar al carro, iniciar pago, compra, cotizar por WhatsApp, abrir el chat) | `feat/analitica` | Eventos visibles en la herramienta |
| 7.4 | Google Search Console y Bing Webmaster con el sitemap, perfil de Google Business del local y Merchant Center (opcional) | — | Propiedades verificadas |

## Fase 8. Infraestructura y salida a producción

| # | Tarea | Rama | Aceptación |
|---|---|---|---|
| 8.1 | Ambiente de staging (`staging.motos360.cl` y `api-staging.motos360.cl`) con su propia base, credenciales TEST de Mercado Pago y `noindex` | `chore/staging` | El dueño revisa el sitio en staging |
| 8.2 | Decidir el hosting de la API: Hostinger Node (según `DESPLIEGUE.md`) o una alternativa (Render, Railway, VPS). Comparar costo, arranque en frío, logs y escalado | `docs/hosting` | Decisión registrada |
| 8.3 | MongoDB Atlas en producción: plan con respaldos automáticos (M0 no tiene) o `mongodump` programado diario con 30 días de retención, y prueba de restauración | `chore/respaldos` | Restauración probada en staging |
| 8.4 | Correo del dominio: SPF, DKIM y DMARC para que los correos no lleguen a spam | — | mail-tester.com ≥ 9/10 |
| 8.5 | Despliegue automático: al hacer merge a `main`, se publica en producción con aprobación manual en GitHub Environments | `chore/cd` | Primer despliegue con aprobación |
| 8.6 | Plan de corte del sitio estático (`chore/deploy-hostinger`) al MERN: migración con `migrar-hostinger` (primero `--probar`), redirecciones 301 de URLs antiguas, ventana de baja venta y plan para volver atrás en menos de 15 minutos | `docs/corte` | Plan aprobado. **El corte se ejecuta solo con un "sí" explícito** |
| 8.7 | Checklist de salida: dominio y SSL, variables de producción (`COOKIE_SECURE=true`, `CORS_ORIGINS`, `TRUST_PROXY`, credenciales `APP_USR` de Mercado Pago), compra real de bajo monto con reembolso, formularios, correos, sitemap y `/salud` | — | Todo marcado; merge de `integracion` a `main` con "sí" |

## Fase 9. Después del lanzamiento

- Dos semanas de seguimiento: errores, pagos fallidos, consultas del chat sin respuesta y velocidad.
- Reunión con el dueño para priorizar mejoras: ventas del local, campañas, cuentas de cliente, Webpay, integración con el sistema de bodega.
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

---

## Formato de los informes del orquestador

Al cerrar cada sesión de trabajo:
1. **Hecho:** tareas cerradas, con el enlace a cada PR.
2. **En curso:** qué falta y para cuándo.
3. **Bloqueos y decisiones:** qué se necesita del equipo o del dueño, con opciones y una recomendación.
4. **Riesgos nuevos**, si aparecieron.
