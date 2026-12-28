# Hoja de ruta de principio a fin

> Vista de todo el proyecto por hitos. El detalle, los criterios de aceptación y el número de PR de cada tarea están en [`docs/PLAN.md`](../PLAN.md). Estado al **26-dic-2026**.
>
> Al cerrar una tarea, su PR actualiza **la fila de esa tarea** aquí y en `docs/PLAN.md`. Nadie edita filas de tareas ajenas.

**Estados:** ✅ lista · 🟨 en curso · ⬜ pendiente · ⛔ bloqueada (espera algo externo) · 👤 la hace una persona, no un agente
**Frentes:** **A** = Andres · **B** = Felipe · **D** = dueño del negocio (Andres hace de puente)
**Columna "Choca con":** tareas que no deben correr al mismo tiempo porque tocan los mismos archivos. Vacía = se puede trabajar en paralelo con todo lo demás.

## Resumen

| Hito | Tema | Avance | Frente principal |
|---|---|---|---|
| H0 | Origen: sitio estático publicado | ✅ | — |
| H1 | Base de trabajo (CI, repo, vulnerabilidades) | ✅ salvo 1.4 y 1.5 | A |
| H2 | Datos reales y catálogo | 🟨 | B (+ D) |
| H3 | Compra en línea, despacho y boleta | 🟨 casi lista | B (3.1) |
| H4 | Panel del dueño | ✅ lista | A |
| H5 | Asistente de atención | 🟨 casi lista | A |
| H6 | Calidad: seguridad, rendimiento, accesibilidad, pruebas, observabilidad | 🟨 en curso | A |
| H7 | Legal, analítica y presencia | 🟨 | A (7.3) + D |
| H8 | Infraestructura y **salida a producción** | 🟨 | A |
| H8B | Mayoristas en línea | ⬜ | B |
| H9 | Después del lanzamiento | ⬜ | A + B |

**Ruta crítica al lanzamiento:** 2.1 datos reales → 2.4 carga en staging → 3.1 Mercado Pago de punta a punta → 6.x calidad → 7.1 legal → 8.1 staging → 8.3 respaldos → 8.6 plan de corte → 8.7 checklist y merge a `main`.

---

## H0. Origen ✅

| # | Ítem | Estado |
|---|---|---|
| 0.1 | Sitio estático con panel demo (`main`) | ✅ |
| 0.2 | Sitio estático publicado en Hostinger con API PHP chica (`chore/deploy-hostinger`), vendiendo | ✅ |
| 0.3 | Migración a monorepo MERN en `integracion`: catálogo, motos, panel, compra con Mercado Pago, formularios, SEO y MCP | ✅ |

## H1. Base de trabajo

| # | Ítem | Estado | Frente | Zona principal | Choca con |
|---|---|---|---|---|---|
| 1.1 | CI con GitHub Actions | ✅ #24 | A | `.github/` | |
| 1.2 | Portar SEO y WebMCP de la rama antigua | ✅ #25 | A | `apps/web` | |
| 1.3 | Plantilla de PR, `.nvmrc`, CONTRIBUTING | ✅ #26 | A | raíz | |
| 1.4 | Borrar las 24 ramas ya integradas | 🟨 👤 espera el "sí" | A | remoto | |
| 1.5 | Protección de ramas en GitHub (ruleset) | 🟨 👤 la activa Andres | A | GitHub | |
| 1.6 | Mongoose 9 sin vulnerabilidades críticas | ✅ #28 | A | | |
| 1.7 | `MP_WEBHOOK_SECRET` obligatorio en producción | ✅ #27 | A | | |
| 1.8 | Pago simulado seguro por defecto | ✅ #30 | A | | |
| 1.9 | Reglas para trabajo en equipo con dos agentes (`CLAUDE.md`, `docs/equipo/`) | ✅ #68 | A | `docs/equipo/` | |

## H2. Datos reales y catálogo

| # | Ítem | Estado | Frente | Zona principal | Choca con |
|---|---|---|---|---|---|
| 2.1 | Recolectar con el dueño los datos de `DATOS-POR-CONFIRMAR.md` | ⬜ 👤 | D (Andres) | — | |
| 2.2a | Exportar el catálogo a Excel/CSV desde el panel (adelantada el 21-dic como respaldo de la 2.5) | ✅ #98 | A (era B) | `modules/catalogo` (nuevo archivo), panel | 2.3c (mismo listado del panel) |
| 2.2b | Importar: leer el archivo, validar fila por fila y mostrar vista previa sin aplicar | ✅ #98 | A (era B) | idem | 2.2a |
| 2.2c | Importar: aplicar lo confirmado, reporte de errores, movimientos de inventario de tipo ajuste | ✅ #98 | A (era B) | idem + `modules/inventario` | 2.2b |
| 2.3a | Compatibilidad: sumar cilindrada al modelo y al esquema en `packages/shared` | ✅ #127 | A (era B) | **zona compartida** | todo lo que toque `shared` o `producto.model.ts` |
| 2.3b | Filtro en la API `/v1/catalogo?moto=` (y que el asistente y el MCP usen la misma función) | ✅ #127 | A (era B) | `modules/catalogo` | 5.x si cambia la firma del buscador por moto (avisar a A) |
| 2.3c | Edición masiva de compatibilidad en el panel | ✅ #127 | A (era B) | panel `ListaProductos`, `EditorProducto` | 2.2a |
| 2.3d | Buscador por moto del inicio y catálogo filtrando con la API | ✅ #127 | A (era B) | `apps/web/src/ui` | 7.3b (mismas páginas, coordinar) |
| 2.3e | Cargar la compatibilidad real (con la importación 2.2) | ⬜ ⛔ datos del dueño | A + D | datos | |
| 2.4 | Cargar los datos reales en staging y revisarlos con el dueño | ⬜ ⛔ 8.1 | B + D | datos | |
| 2.5a | Interfaz del conector, proveedor falso, marca "manual", pantalla "Sistema local" | ✅ #42 | — | | |
| 2.5b | Integración real con Bsale (API v1, una sola conexión): stock por SKU y sucursal, listas de precios normal y de oferta, e informar las ventas web | 🟨 proveedor preparado y probado sin token (#113); ⛔ espera token, sucursal y uso de las listas del dueño | A | `modules/inventario-externo`, `config/env.ts`, `.env.example` | |

## H3. Compra en línea, despacho y boleta

| # | Ítem | Estado | Frente | Zona principal | Choca con |
|---|---|---|---|---|---|
| 3.1a | Matriz de casos de Mercado Pago documentada (aprobado, rechazado, pendiente, webhook repetido, vuelta sin webhook, pago tardío, `por-cotizar`) | ✅ `docs/MERCADOPAGO.md` | A (era B) | `docs/` | |
| 3.1b | Pruebas automáticas de la matriz con Mercado Pago simulado | ✅ `mercadopago-matriz.test.ts` | A (era B) | `apps/api/tests`, `modules/pedidos` | 6.1 (S1 toca `pedidos.routes.ts`: esperar su merge) |
| 3.1c | Reembolsos y contracargos reflejados en el pedido (hallazgo B10) | ✅ | A (era B) | `modules/pedidos` | 3.1b |
| 3.1d | Prueba manual con credenciales TEST en staging | ⬜ ⛔ 8.1 | B (+ A da el ambiente) | staging | |
| 3.1e | Buscar en Mercado Pago los pagos que se quedaron sin aviso, antes de anular el pedido | ✅ #102 | A | `modules/pedidos`, `app.ts`, `server.ts` | |
| 3.2 | Vencimiento de reservas y anti-acaparamiento | ✅ #47 | — | | |
| 3.3 | Correos transaccionales | ✅ #50 | — | | |
| 3.4 | Checkout mixto con despacho cotizado | ✅ #51 #55 | — | | |
| 3.5A | Documento tributario manual y devoluciones | ✅ #55 #57 #60 | — | | |
| 3.5B | Documento tributario automático: boleta, factura y nota de crédito desde Bsale, con la misma conexión de la 2.5b | 🟨 emisión preparada y probada sin token, sin conectar a los pedidos; ⛔ después de la 2.5b | A | `modules/inventario-externo/bsale.ts` | |
| 3.6 | Interruptor de venta en línea y botones de contacto del panel | ✅ #43 | — | | |
| 3.7 | Modelos de mayorista y factura en `shared` | ✅ #46 | — | | |
| 3.8 | Encender la venta en línea | ⬜ 👤 decisión del dueño tras 3.1 | D | panel | |

## H4. Panel del dueño

| # | Ítem | Estado | Frente | Zona principal | Choca con |
|---|---|---|---|---|---|
| 4.1 | Resumen del negocio (dashboard) | ✅ #60 | — | | |
| 4.2 | Inventario con movimientos | ✅ #36 | — | | |
| 4.3 | Usuarios, roles y registro de cambios | ✅ #32 | — | | |
| 4.4a | Clientes y mayoristas: armar la lista desde pedidos y solicitudes (API) | ✅ #105 | A (era B) | `modules/clientes` (nuevo) + registro en `app.ts` | |
| 4.4b | Pantalla de clientes en el panel, con permiso en `permisos.ts` | ✅ #105 | A (era B) | panel (nuevo archivo) + `PanelApp.tsx` + `shared/permisos.ts` | 6.4 (A7 toca el panel: esperar su merge para `PanelApp.tsx`) |
| 4.4c | Exportar clientes a Excel | ✅ #105 | A (era B) | idem | 4.4b |
| 4.5 | Ventas del local (POS) y campañas | ⬜ 👤 solo si el dueño las pide | D | | |
| 4.6 | Crear familias y borrar las que no tengan productos | ✅ #106 | A (era B) | `modules/catalogo`, panel `Categorias.tsx` | 2.3a (modelos de familia y producto) |
| 4.7 | Borrar fotos que ningún producto ni moto use, limpieza manual desde el panel (solo dueño) | ✅ #128 | A (era B) | `modules/fotos`, panel | 6.1 (S1 toca `modules/fotos`: esperar su merge) |
| 4.8 | Archivar y borrar solicitudes (spam y pedidos de eliminación de datos), con registro en la auditoría | ✅ #104 | A (era B) | `modules/solicitudes`, `modules/auditoria`, panel `Solicitudes.tsx` | 6.4 (A7 toca el panel) |
| 4.9 | Pedido manual: registrar en el panel ventas por WhatsApp y teléfono (descuenta stock y cuenta en el resumen) | ⬜ ⛔ decisión del dueño | B | `modules/pedidos`, panel | 3.1b |
| 4.10 | Testimonios reales de clientes: formulario en la tienda, filtro automático y aprobación en el panel; los de ejemplo quedan mientras no haya aprobados | ✅ #108 (por revisar) | A | `modules/testimonios` (nuevo), `modules/sitio`, panel `Testimonios.tsx`, página `/testimonio` | `packages/shared`, `app.ts`, `PanelApp.tsx` (zonas compartidas) |
| 4.11 | SKU en todo el panel y en los pedidos, sin repetidos | ✅ #131 (por revisar) | A | `producto.model.ts` (índice), `admin/items.service.ts`, `catalogo/planilla.service.ts`, panel | `producto.model.ts`, `packages/shared` (solo un comentario) (zonas compartidas) |
| 4.12 | Datos personales: entregar y borrar lo de una persona, y plazo de conservación de solicitudes | ✅ #151 (falta el plazo de los pedidos pagados) | A | `modules/clientes`, panel `Clientes.tsx` | `packages/shared`, `pedido.model.ts`, `app.ts` (zonas compartidas) |
| 4.13 | Estadísticas en el panel: visitas, productos, ventas, asistente y zonas calientes, con Excel | ✅ #161 | A | `modules/estadisticas` (nuevo), panel `Estadisticas.tsx`, `lib/medicion.ts` | `packages/shared`, `pedido.model.ts`, `app.ts`, `PanelApp.tsx`, CSP (zonas compartidas) |

## H5. Asistente de atención (sin IA)

| # | Ítem | Estado | Frente | Zona principal | Choca con |
|---|---|---|---|---|---|
| 5.1 | Diseño (`docs/CHATBOT.md`) | ✅ #33 | — | | |
| 5.2 | Motor de respuestas en la API | ✅ #54 | — | | |
| 5.3 | Puntaje de intención de compra y derivación a WhatsApp | ✅ #54 | — | | |
| 5.4 | Widget en la tienda (4,7 kB gzip) | ✅ #61 | — | | |
| 5.5 | Conversaciones en el panel y preguntas sin respuesta | ✅ #59 | — | | |
| 5.6 | 30 preguntas reales de clientes con prueba automática (≥ 80 % sin derivar) | 🟨 borrador, ampliado con más de 100 preguntas frecuentes; ⛔ preguntas reales de los vendedores | A | `apps/api/tests/asistente` | |
| 5.7 | Ajustes tras probarlo con los vendedores: sinónimos, preguntas frecuentes, textos | ⬜ | A | `modules/asistente`, widget | 2.3b (si cambia el buscador por moto) |
| 5.8 | Encender el asistente en producción | ⬜ 👤 decisión del dueño | D | panel | |

## H6. Calidad

| # | Ítem | Estado | Frente | Zona principal | Choca con |
|---|---|---|---|---|---|
| 6.1 | Seguridad de la API: hallazgos medios y bajos (S1) | ✅ medios #71, bajos #95, segunda revisión #133, tercera (modo con IA) #166 | A | `app.ts`, `config/env.ts`, `middlewares`, `auth`, `fotos`, `pedidos.routes.ts`, `agentes` | 3.1b, 4.4a (registro en `app.ts`) |
| 6.2 | Cabeceras de seguridad de la tienda: CSP, HSTS (S2) | ✅ #73 | A | `public/.htaccess`, `nginx.conf` | 7.3c (la CSP debe permitir la analítica) |
| 6.3 | Rendimiento (bundle 120 kB, imágenes, fuentes, caché) | ✅ T1–T7, medido con el catálogo grande #137 | — | | |
| 6.4 | Accesibilidad: falta el panel (A7) | ✅ #74 | A | `apps/web/src/admin/panel/**` | 2.2, 2.3c, 4.4b (panel) |
| 6.5 | Pruebas de punta a punta con Playwright (E) | ✅ #75, ampliadas en #154 | A | `e2e/`, `.github/workflows` | |
| 6.6 | Observabilidad: errores, id por solicitud, alerta de `/salud` | ✅ #77; Sentry conectado en el código, falta cargar `ERRORES_DSN` | A | `server.ts`, `lib/logger.ts`, web | |

## H7. Legal, analítica y presencia

| # | Ítem | Estado | Frente | Zona principal | Choca con |
|---|---|---|---|---|---|
| 7.1 | Razón social, RUT, términos, privacidad, cambios y devoluciones; revisión del abogado | 🟨 propuesta lista; ⛔ abogado y datos | D (Andres) | `LegalPages.tsx`, contenido del sitio | |
| 7.2 | Aviso de cookies con consentimiento real | ✅ #52 | — | | |
| 7.3a | Conectar la herramienta de analítica en `apps/web/src/lib/analytics.ts` | 🟨 Google Analytics 4 programado en #136; ⛔ falta la cuenta (el ID se pega en Panel → Configuración) | A | `lib/analytics.ts` | |
| 7.3b | Eventos del embudo: ver producto, agregar al carro, iniciar pago, compra, cotizar por WhatsApp, abrir el chat | ✅ #136 | A | páginas de la tienda | 2.3d |
| 7.3c | Permitir el dominio de la analítica en la CSP | ✅ #136 | A | `.htaccess`, `nginx.conf` | 6.2 (esperar su merge) |
| 7.4 | Search Console, Bing, Google Business, Merchant Center | ⬜ 👤 | A + D | fuera del repo | |

## H8. Infraestructura y salida a producción

| # | Ítem | Estado | Frente | Zona principal | Choca con |
|---|---|---|---|---|---|
| 8.1 | Crear staging (`staging.motos360.cl`, `api-staging…`) | 🟨 guía lista (#49); falta crearlo | A | Hostinger, Atlas | |
| 8.2 | Hosting de la API: Hostinger Node.js | ✅ #67 | — | | |
| 8.3 | Respaldos de MongoDB y prueba de restauración | ✅ #78 scripts; workflow a Google Drive listo (faltan los secretos y la prueba en staging) | A | `scripts/`, `.github/workflows/respaldo.yml`, docs | |
| 8.4 | SPF, DKIM y DMARC del dominio | ⬜ 👤 | A | DNS | |
| 8.5 | Despliegue con aprobación manual (GitHub Environments) | ✅ #79 preparado, sin ejecutar | A | `.github/workflows` | 6.5 (mismo directorio) |
| 8.6 | Plan de corte del sitio estático al MERN (migración, 301, volver atrás en < 15 min) | ✅ preparado (`PLAN-CORTE.md`), ensayo completo en local con los datos reales (24-dic); fichas nuevas sin volver a publicar (#134); segundo ensayo con las fotos del dueño (#156) y compras simultáneas (#153); falta ensayo en staging | A | `docs/`, `migrar-hostinger` | |
| 8.7 | Checklist de salida y merge de `integracion` a `main` (con "sí") | ⬜ 👤 | A | | |

## H8B. Mayoristas en línea (después del lanzamiento)

| # | Ítem | Estado | Frente | Zona principal | Choca con |
|---|---|---|---|---|---|
| 8B.1 | Solicitud → aprobación en el panel → cuenta | ⬜ | B | `modules/mayoristas` (nuevo), panel | 4.4 (reusar la lista de clientes) |
| 8B.2 | Ingreso con enlace mágico, sesión separada del panel | ⬜ | B | `modules/mayoristas`, `auth` | 6.1 (sesión) |
| 8B.3 | Precios mayoristas por regla | ⬜ ⛔ regla del dueño | B | catálogo | 2.5b |
| 8B.4 | Pedidos de mayorista con factura | ⬜ | B | `modules/pedidos`, checkout | |
| 8B.5 | Precios mayoristas fuera de rutas públicas, prerender y MCP | ⬜ | B (A revisa el MCP) | pruebas | |

## H9. Después del lanzamiento

| # | Ítem | Estado | Frente |
|---|---|---|---|
| 9.1 | Dos semanas de seguimiento: errores, pagos fallidos, chats sin respuesta, velocidad | ⬜ | A + B |
| 9.2 | Priorizar con el dueño: ventas del local, campañas, Webpay | ⬜ 👤 | D |
| 9.3 | Modo con IA del asistente, además del guiado, con tope de gasto (adelantado). Falta probarlo con un token y un Atlas reales, y la política de privacidad | 🟨 | A |
| 9.4 | Revisión mensual de dependencias y respaldos | ⬜ | A + B, por turnos |
