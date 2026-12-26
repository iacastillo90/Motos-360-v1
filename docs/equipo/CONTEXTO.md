# Contexto del proyecto

> Para personas y agentes que llegan al proyecto. Estado al **21-dic-2026**. Si algo de aquí no calza con el código, manda el código: corrígelo en este archivo en tu próximo PR.

## De qué va

**Motos 360 Importadora** (Lira 683, Santiago) vende motos 0 km, repuestos, lubricantes y accesorios, al detalle y por mayor. El proyecto es su tienda en línea más un panel para que el dueño y sus vendedores operen el negocio sin depender del equipo técnico.

Objetivos de la versión 1:
- Tienda con el catálogo real (precio y stock al día), buscador de repuestos por moto y fichas de motos.
- Compra en línea con Mercado Pago: retiro en el local con pago inmediato y despacho cotizado por el local antes de cobrar.
- Panel `/admin`: productos, motos, fotos, stock con movimientos, pedidos, documentos tributarios (manual), solicitudes, usuarios con roles, resumen del negocio.
- Asistente de atención **sin IA** (sin costo por uso) que responde con datos reales y deriva a WhatsApp cuando hay intención de compra.
- Buen SEO y legible por agentes de IA (prerender, `llms.txt`, MCP, WebMCP).
- Después del lanzamiento: mayoristas con cuenta y precios propios.

## Las tres ramas largas

| Rama | Qué es | Regla |
|---|---|---|
| `integracion` | **El proyecto vivo**: monorepo MERN. Aquí se trabaja | Solo entra por PR |
| `main` | Versión anterior: sitio estático (Vite + React, datos en el código) con un panel demo. Es la rama por defecto de GitHub | No se toca sin "sí" de Andres. Recibe `integracion` en la salida a producción (8.7) |
| `chore/deploy-hostinger` | Lo que está **publicado y vendiendo** hoy en motos360.cl (sitio estático + API PHP chica) | No se toca hasta el corte (8.6), y solo con "sí" |

Hay más de 60 ramas viejas en el remoto: la mayoría ya están integradas (lista en el Anexo A de `docs/PLAN.md`). No se borran sin "sí".

## Arquitectura

Monorepo con npm workspaces, Node 22 (`.nvmrc`), TypeScript en todo.

| Carpeta | Qué es | Producción |
|---|---|---|
| `apps/web` | Tienda y panel `/admin`: React 19, Vite, Tailwind 4. Prerender a HTML y Markdown en el build (`scripts/prerender.mjs`, necesita la API encendida) | Estático en Hostinger (`motos360.cl`) |
| `apps/api` | API REST: Express 5, MongoDB con Mongoose 9, pino, helmet, límites de solicitudes, CSRF por origen + encabezado `X-Motos360` | App Node.js en Hostinger (`api.motos360.cl`), decidido el 21-dic |
| `packages/shared` | Tipos y validación con zod que usan la API y la tienda (pedidos, permisos, checkout, factura, mayoristas, reservas, sitio) | Se incluye al compilar |

Módulos de la API (`apps/api/src/modules/`): `admin`, `agentes` (MCP), `asistente`, `auditoria`, `auth`, `catalogo`, `correos`, `fotos`, `inventario`, `inventario-externo`, `pedidos`, `resumen`, `sitio`, `solicitudes`, `usuarios`.

Panel (`apps/web/src/admin/panel/`): Resumen, productos y motos (lista, editor, ficha, nuevo), categorías, inventario, sincronización con el sistema local, pedidos, solicitudes, asistente, sitio, usuarios, cuenta, registro de cambios.

Pruebas: vitest en la API (`apps/api/tests`, ~30 archivos) y pruebas de la tienda contra la API real (`apps/web/tests`). **Todas necesitan MongoDB** (`docker compose up -d mongo`). En `integracion` pasan lint, build y unas 400 pruebas. CI en `.github/workflows/ci.yml`: lint, build con prerender, tope de 150 kB gzip de JS inicial por ruta, pruebas y `npm audit` sin críticas.

Documentos que conviene conocer: `README.md` (cómo correr), `CONTRIBUTING.md`, `docs/PLAN.md` (todas las tareas con criterios), `docs/DESPLIEGUE.md`, `docs/STAGING.md`, `docs/CHATBOT.md`, `docs/PANEL.md`, `docs/CORREOS.md`, `docs/MAYORISTAS.md`, `docs/INVENTARIO-EXTERNO.md`, `docs/AGENTES.md` (SEO y MCP), las tres auditorías (`docs/AUDITORIA-*.md`) y `docs/DATOS-POR-CONFIRMAR.md`.

## Decisiones vigentes del dueño (no reabrir sin preguntar)

- **Venta en línea apagada** (`tienda.ventaEnLinea: false`) hasta cerrar 3.1 (Mercado Pago de punta a punta), 3.4 y 3.5A. Hoy se vende por WhatsApp y teléfono.
- **Solo Mercado Pago** al lanzar (sin Webpay).
- **Checkout mixto:** retiro = pago inmediato; despacho = estado `por-cotizar`, el local cotiza y el cliente paga con el mismo enlace privado.
- **Documento tributario manual** para lanzar (3.5A, hecho); automático (3.5B) cuando se sepa qué sistema usa el local.
- **Fuente de verdad de precio, stock y SKU:** el sistema de inventario del local (2.5). Gana el sistema, salvo productos marcados "manual". El panel manda en fotos, descripciones, familia, compatibilidad y visibilidad.
- **Clientes sin cuenta** (compran como invitados con enlace privado). Solo los mayoristas tendrán cuenta (Fase 8B).
- **Asistente con dos modos** (Andres, 26-dic-2026): guiado, sin costo y por defecto, y con IA, que el dueño enciende en el panel con su propio token y un tope de gasto. La IA responde solo con datos públicos de la tienda (`docs/ASISTENTE-IA.md`).
- **Rendimiento:** Lighthouse móvil ≥ 90 y JS inicial ≤ 150 kB gzip por ruta (hoy la más pesada está en ~120 kB).
- **Rojo de marca** `#d41a23` (aprobado por contraste).
- **Modo claro por defecto** (22-dic-2026, vía Andres), aunque el equipo del visitante esté en oscuro. Se cambia con el botón del menú; el panel va siempre en oscuro. Los colores de los dos modos están en `apps/web/src/index.css` («MODO CLARO Y OSCURO»): en componentes nuevos usar las clases con nombre (`bg-superficie`, `text-texto`, `bg-hundido/40`…), no colores fijos.
- **Precios con IVA:** la tienda guarda y muestra el precio final con IVA. El "Precio Venta Bruto" del Excel del dueño ya lo incluye (23-dic-2026, vía Andres), así que la importación lo toma tal cual.
- **Agotados en el Excel del dueño:** vienen con stock 0 y quedan ocultos (23-dic-2026, vía Andres). Al volver a tener stock no se muestran solos.
- **Hosting de la API:** Hostinger Node.js.
- **Errores:** Sentry (22-dic-2026), plan gratis, sin datos personales y solo en producción y staging.
- **Respaldos:** GitHub Actions con `mongodump` hacia un almacenamiento externo (22-dic-2026). No dependen de Atlas ni de Hostinger. El almacenamiento es **Google Drive de la cuenta original**, la misma de Hostinger (23-dic-2026).
- **Analítica** (24-dic-2026, Andres): Google Analytics 4, solo con consentimiento, sin datos personales ni publicidad. Apagada hasta tener la cuenta.
- **Conservación de solicitudes** (26-dic-2026, Andres): contacto, mayoristas y reservas de moto se borran solas a los 12 meses sin cambios. Los pedidos pagados no se borran.
- **Montos del resumen** solo para el dueño; el vendedor ve los conteos.
- **Testimonios de demostración** (23-dic-2026, Andres): se mantienen a la vista mientras se piden los reales con permiso de cada cliente; no se ocultan en ninguna rama. Su administración desde el panel es la 4.10.
- **Promesas comerciales sin confirmar fuera del sitio** (23-dic-2026, Andres): sin envío gratis, sin cuotas sin interés y despacho sin plazo ("te cotizamos el envío") hasta que el dueño confirme; garantía como "Garantía legal de 6 meses"; Webpay Plus fuera de los medios de pago (#110 en el sitio publicado, #111 en `integracion`).

## Pendientes del dueño (bloquean tareas)

- Bsale, el sistema del local (bloquea 2.5b y 3.5B): **token de la API de Bsale** (se guarda solo como variable de entorno del hosting, nunca en el repo ni en el chat), **sucursal o bodega que abastece la web** y **uso de las listas de precios normal y de oferta** (qué lista es el precio de la web y si las ofertas salen de una lista de Bsale o se siguen poniendo en el panel). **Quién emite las boletas de la web, desde qué sucursal, y si rebajan stock al emitirse** (por defecto se asume que sí, para no descontar dos veces). Para la 3.5B, además: id del IVA, SKU del despacho y tipo de la nota de crédito de la cuenta, y el visto bueno del contador. Detalle en `docs/INVENTARIO-EXTERNO.md`, sección Bsale.
- Datos reales de `docs/DATOS-POR-CONFIRMAR.md` (contacto, condiciones, motos, precios, compatibilidad).
- Courier, productos que no se despachan y plazo de respuesta de una cotización.
- Horario de atención humana y WhatsApp al que deriva el asistente; preguntas reales de clientes para la 5.6.
- Autorizar el acceso a Google Drive de la cuenta original para los respaldos (8.3).
- Cuenta de Google Analytics 4 de la tienda y su ID de medición (7.3, pasos en `docs/ANALITICA.md`).
- Regla de precio mayorista, compra mínima y forma de pago (8B).
- Revisión de un abogado de términos y privacidad (7.1).

## Deuda técnica y riesgos conocidos

| Tema | Detalle | Dónde se resuelve |
|---|---|---|
| Hallazgos medios y bajos de seguridad | M1 (token `?t=` en logs), M3, M6, M7, M10, B1–B6, B8, B9, B11, I1, I3 de `docs/AUDITORIA-SEGURIDAD.md` | 6.1, en curso (frente A) |
| Cabeceras de la tienda | Sin CSP, HSTS ni Permissions-Policy (M4) | 6.2, en curso (frente A) |
| Accesibilidad del panel | Tarea 7 de `docs/AUDITORIA-ACCESIBILIDAD.md` | 6.4, en curso (frente A) |
| Sin pruebas de punta a punta | No hay Playwright contra Docker | 6.5, en curso (frente A) |
| Sin observabilidad | Sin captura de errores, sin `unhandledRejection`/`uncaughtException` (B7), sin alerta de `/salud` | 6.6 (frente A) |
| Sin respaldos | Scripts listos (#78); falta el workflow de GitHub Actions hacia Google Drive | 8.3 (frente A) |
| Sin staging | Configuración lista (#49), falta crear el ambiente | 8.1 (frente A) |
| Datos de demostración | Precios, stock y fichas de motos son de demo; marcas `CONFIRMAR` en el código | 2.1 / 2.4 (dueño + frente B) |
| Compatibilidad vacía | Los productos no tienen motos confirmadas, así que el filtro del catálogo no aparece. Las herramientas para cargarlas ya están (panel en grupo y Excel); falta que el dueño confirme | 2.3e (dueño) |
| Mercado Pago sin prueba real | Matriz, pruebas simuladas y reembolsos listos (`docs/MERCADOPAGO.md`); falta probar con credenciales TEST en staging | 3.1d |
| Inventario externo | Solo interfaz y proveedor falso (#42) | 2.5 (frente B, bloqueada) |
| Migración desde el PHP | `migrar-hostinger` pisa ediciones (M8); el panel PHP antiguo seguirá publicado en el mismo origen (M9) | 8.6 (frente A) |
| Commit huérfano en hostinger | "Panel /admin: cambiar el título…" está solo en `chore/deploy-hostinger`; en el MERN ya se edita el nombre | Confirmar en 8.6 |
| Ramas viejas | ~60 ramas en el remoto, 24 listas para borrar | 1.4 (espera "sí") |
| Protección de ramas | Falta activar el ruleset en GitHub | 1.5 (Andres) |
| Build depende de la API | El prerender necesita la API con datos; sin ella la tienda queda sin dibujar (válido en Docker, no en producción) | Conocido, documentado en `docs/AGENTES.md` |
