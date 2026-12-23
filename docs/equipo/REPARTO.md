# Reparto del trabajo en dos frentes

> Objetivo: que Andres y Felipe avancen en paralelo, cada uno con su agente, **sin pisarse**. Cada frente tiene sus tareas, sus carpetas y un orden sugerido en problemas chicos (un PR cada uno, idealmente de menos de un día). Estado de cada tarea: [`HOJA-DE-RUTA.md`](HOJA-DE-RUTA.md). Quién trabaja en qué ahora: [`TABLERO.md`](TABLERO.md).

## Frente A: Andres

**Tema:** asistente de atención, calidad, seguridad, infraestructura, despliegue y salida a producción. También hace de puente con el dueño (datos, decisiones, abogado).

**Carpetas propias:**
- `apps/api/src/modules/asistente/`, `apps/api/src/modules/agentes/` (MCP), `apps/web/src/lib/asistente.ts`, el widget `apps/web/src/ui/components/asistente/` y `apps/web/src/admin/panel/Asistente.tsx`
- `apps/api/src/middlewares/`, `apps/api/src/lib/logger.ts`, `apps/api/src/server.ts`, `apps/api/src/modules/auth/`, `apps/api/src/modules/fotos/`
- `e2e/` (Playwright), `.github/workflows/`, `scripts/`, `docker-compose.yml`, `apps/web/public/.htaccess`, `apps/web/nginx.conf`
- `docs/DESPLIEGUE.md`, `docs/STAGING.md`, `docs/CHATBOT.md`, `docs/AUDITORIA-*.md`

**Orden sugerido:**

| Paso | Problema chico | Tarea |
|---|---|---|
| A1 | Integrar la tanda en curso, de a un PR: S1 seguridad de la API, S2 cabeceras, A7 accesibilidad del panel, E Playwright | 6.1, 6.2, 6.4, 6.5 |
| A2 | Observabilidad: conectar Sentry (decidido el 22-dic) | 6.6 |
| A3 | Respaldos de MongoDB y prueba de restauración | 8.3 |
| A4 | Despliegue con aprobación manual | 8.5 |
| A5 | Crear staging y dárselo al frente B para 2.4 y 3.1d | 8.1 |
| A6 | Asistente: 30 preguntas reales y ajustes con los vendedores | 5.6, 5.7 |
| A7 | SPF, DKIM y DMARC; Search Console | 8.4, 7.4 |
| A8 | Plan de corte y checklist de salida | 8.6, 8.7 |
| A9 | IA en el asistente con tope de gasto (después del lanzamiento) | 9.3 |

## Frente B: Felipe

**Tema:** catálogo y datos, panel de clientes, analítica, pruebas de Mercado Pago y, después del lanzamiento, mayoristas en línea.

**Carpetas propias:**
- `apps/api/src/modules/catalogo/`, `apps/api/src/modules/inventario-externo/`, módulos nuevos `clientes/` y `mayoristas/`
- Panel: `ListaProductos.tsx`, `EditorProducto.tsx`, `Ficha.tsx`, `NuevoItem.tsx`, `Categorias.tsx`, `Sincronizacion.tsx` y pantallas nuevas (importar, clientes, mayoristas)
- `apps/web/src/lib/analytics.ts` y los eventos en las páginas de la tienda
- `apps/api/src/seed/datos/` (datos del catálogo)
- Pruebas de pedidos y Mercado Pago (`apps/api/tests/pedidos*.test.ts`, nuevas `mercadopago-*.test.ts`)
- `docs/INVENTARIO-EXTERNO.md`, `docs/MAYORISTAS.md`, la nueva matriz de Mercado Pago

**Orden sugerido** (el 1 no choca con nada de lo que está en curso; empieza por ahí):

| Paso | Problema chico | Tarea | Ojo con |
|---|---|---|---|
| B1 | Leer el repo y entregar un diagnóstico propio (sin cambiar código) | — | |
| B2 | Matriz de casos de Mercado Pago en `docs/` | 3.1a | La tomó el frente A (22-dic) |
| B3 | Exportar el catálogo a Excel/CSV | 2.2a | La tomó el frente A (22-dic), ver el final |
| B4 | Importar con vista previa y validación por fila | 2.2b | La tomó el frente A (22-dic) |
| B5 | Aplicar la importación con reporte y movimientos de inventario | 2.2c | La tomó el frente A (22-dic) |
| B6 | Cilindrada en el modelo y en `packages/shared` | 2.3a | **Zona compartida**: aviso previo y PR chico, primero |
| B7 | Filtro por moto en la API, usado también por el asistente y el MCP | 2.3b | Avisar al frente A si cambia la firma de la función |
| B8 | Edición masiva de compatibilidad en el panel | 2.3c | Esperar que A7 (accesibilidad del panel) esté integrado |
| B9 | Buscador por moto del inicio y del catálogo contra la API | 2.3d | |
| B10 | Pruebas automáticas de la matriz de Mercado Pago | 3.1b | La tomó el frente A (22-dic) |
| B11 | Reembolsos y contracargos en el pedido | 3.1c | La tomó el frente A (22-dic) |
| B12 | Clientes y mayoristas: API, pantalla y exportación | 4.4a–c | Las tomó el frente A (22-dic) |
| B12b | Familias, limpieza de fotos sin uso y archivo de solicitudes | 4.6, 4.7, 4.8 | La 4.6 y la 4.8 las tomó el frente A (22-dic); queda la 4.7. 4.7 toca `modules/fotos` (frente A): esperar S1 y pedir revisión de A |
| B13 | Analítica conectada y eventos del embudo (cuando el dueño elija herramienta) | 7.3a–b | |
| B14 | Dominio de la analítica en la CSP | 7.3c | Esperar que S2 (6.2) esté integrado |
| B15 | Cargar datos reales en staging con el dueño | 2.3e, 2.4 | Necesita staging (A5) y los datos del dueño |
| B16 | Integración real del inventario (Bsale) y documentos automáticos | 2.5b, 3.5B | El sistema es Bsale (22-dic). Futura: espera token y sucursal del dueño. Frente por confirmar |
| B17 | Mayoristas en línea (después del lanzamiento) | 8B.1–8B.5 | 8B.5: el frente A revisa el MCP |

## Puntos de contacto entre frentes

| Punto | Quién manda | Qué hacer |
|---|---|---|
| Buscador por moto (2.3b) lo usan el asistente y el MCP | B | Mantener la función compartida; si cambia su firma, avisar en el tablero y actualizar las llamadas en el mismo PR, con revisión de A |
| Menú del panel (`PanelApp.tsx`), rutas (`App.tsx`, `app.ts`) | Quien lo anunció primero en el tablero | Cambios mínimos (una línea por entrada nueva) y rebase antes de integrar |
| `packages/shared` y modelos | Quien lo anunció primero | PR chico solo con el contrato, se integra antes de la lógica |
| CSP (6.2) y analítica (7.3c) | A define la CSP; B suma el dominio | B espera el merge de S2 |
| Staging (8.1) | A lo crea | B lo usa para 2.4 y 3.1d |
| Decisiones del dueño | Andres las pide | Se anotan en `docs/equipo/CONTEXTO.md` (sección "Decisiones vigentes") |

## Cómo se integra

1. El PR va a `integracion`, con la plantilla completa y el CI en verde.
2. Si toca solo carpetas del propio frente: lo integra la persona dueña del frente.
3. Si toca una zona compartida o una carpeta del otro frente: necesita la aprobación del otro frente en GitHub.
4. Antes de integrar, la rama se pone al día con `integracion` (`git merge origin/integracion` o rebase de tu propia rama) y se vuelven a correr lint, pruebas y build.
5. Merge de a uno. Después de cada merge, el siguiente PR se pone al día antes de integrarse.
6. Nadie integra a `main` ni a `chore/deploy-hostinger`: eso es solo con "sí" de Andres, en la salida a producción.

## Si el reparto cambia

Se edita este archivo en un PR propio, aprobado por ambos. Si un frente se queda sin trabajo desbloqueado, toma tareas del otro **solo después de acordarlo** y de dejarlo en el tablero.

## Cambios al reparto (22-dic-2026)

**Para Felipe.** Andres decidió que el frente A hiciera la **2.2, exportar e importar productos con Excel** (pasos B3, B4 y B5), y pidió integrarla dejando este aviso. Ya está en `integracion` con el PR #98. No hay que hacerla de nuevo: el frente B sigue con la 2.3 (paso B6). El módulo `catalogo` sigue siendo tuyo.

**Qué hace:** Panel → Productos → "Descargar o subir Excel". Las reglas completas están en [`docs/PANEL.md`](../PANEL.md#excel-de-productos-22).

**Archivos compartidos o tuyos que cambiaron:**

| Archivo | Cambio |
|---|---|
| `packages/shared/src/planilla.ts` (nuevo) y una línea en `index.ts` | Columnas del Excel y tipos de la revisión |
| `apps/api/package.json` y `package-lock.json` | Dos librerías nuevas: `fflate` y `saxen`. Corre `npm ci` al actualizarte |
| `apps/api/src/app.ts` | Rutas `/v1/admin/catalogo/…` |
| `apps/api/src/modules/catalogo/planilla.routes.ts` y `planilla.service.ts` (nuevos) | Exportar, revisar y aplicar |
| `apps/web/src/admin/panel/PanelApp.tsx` | Ruta `/admin/planilla` |
| `apps/web/src/admin/panel/ListaProductos.tsx` | Botón que lleva a la planilla |

No cambió ningún modelo de MongoDB ni ningún permiso.

**Lo que te afecta más adelante:**
- **2.3 (compatibilidad por moto):** la planilla no la trae. Si la carga va a ser por Excel, se agrega como columna en `COLUMNAS_PLANILLA` y se valida en `planilla.service.ts`.
- **SKU:** los productos del catálogo inicial no tienen. La primera vez se asignan con la columna "Código web".
- **Formato del dueño:** llegó el 23-dic y se lee sin cambiarlo (detalle en `docs/PANEL.md`, "Excel de productos"). Los productos de la tienda todavía no tienen SKU. Desde el 23-dic la importación también puede **crear** los SKU que faltan: quedan ocultos, sin foto y en la familia de paso `sin-familia` / `por-asignar` (constantes `FAMILIA_SIN_ASIGNAR` y `SUBCATEGORIA_SIN_ASIGNAR` en `packages/shared/src/planilla.ts`), que no existe como familia. No se pueden mostrar hasta elegirles una familia, en la ficha o con las columnas Familia y Subcategoría de la planilla.

Si algo no te calza, anótalo en la sección de hallazgos del [tablero](TABLERO.md) o coméntalo en el PR #98.
