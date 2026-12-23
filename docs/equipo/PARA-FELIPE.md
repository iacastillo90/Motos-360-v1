# Para Felipe: qué cambió en tu frente

> Andres decidió el 22-dic-2026 que el frente A tomara estas tareas del frente B y las integrara en `integracion`. Aquí está lo que se hizo, para que tú y tu agente no lo repitan. Si algo no te cuadra, anótalo en [`TABLERO.md`](TABLERO.md) (sección "Hallazgos para el otro frente") o abre un PR.

**Antes de seguir trabajando:** trae los cambios a tu rama con `git fetch origin && git merge origin/integracion`.

La importación y exportación de productos con Excel (2.2) también la hizo el frente A: está en [`REPARTO.md`](REPARTO.md#cambios-al-reparto-22-dic-2026).

## Pagos de Mercado Pago (3.1a, 3.1b y 3.1c)

**Qué ya está hecho, no lo tomes:**

| Tarea | PR | Qué trae |
|---|---|---|
| 3.1a | #97 | Matriz de 24 casos en [`docs/MERCADOPAGO.md`](../MERCADOPAGO.md) |
| 3.1b | #99 | Pruebas con un Mercado Pago falso y tres fallas corregidas (pago al vencer la reserva, avisos simultáneos y segundo pago) |
| 3.1c | #100 y #101 | Reembolsos, reclamos y contracargos en el pedido, el panel, el resumen y un correo a la tienda |

**Zona compartida que cambió (#100). Se integró sin tu revisión previa, por decisión de Andres: revísala cuando puedas.**

- `packages/shared/src/pedidos.ts`: tipos `ReversaPago` y `SituacionReversa`, y las funciones `pagoRevertido` y `siguientesEstados`. `devolucionPendiente` ahora da `false` si Mercado Pago ya informó que el dinero salió de la tienda.
- `apps/api/src/modules/pedidos/pedido.model.ts`: campo opcional `pago.reversa`. No necesita migración.

**Lo que tienes que saber si tocas pedidos (por ejemplo, la 4.9):**

- Para saber a qué estado puede pasar un pedido usa `siguientesEstados(pedido)`, no `SIGUIENTES_ESTADOS` directo: con el pago devuelto o en contracargo solo se puede anular.
- `pago.estado` sigue en `approved` aunque el dinero se haya devuelto. Lo devuelto se mira en `pago.reversa`.
- Las ventas del resumen no cuentan los pedidos devueltos y descuentan los reembolsos parciales. Si haces otro reporte, usa la misma regla.
- 3.1e: antes de cada barrido de vencidos la API busca en Mercado Pago los pagos que se quedaron sin aviso (`pagos-perdidos.ts`). Toda pasarela implementa ahora `buscarPagos`, y `crearApp` acepta `pagos` ya armado.
- Para probar pagos reutiliza `apps/api/tests/mercadopago-falso.ts`.

**Qué falta:** la 3.1d (prueba manual con credenciales TEST), que espera staging (8.1). La lista de lo que hay que mirar está al final de `docs/MERCADOPAGO.md`.

## Mejoras del panel (4.4, 4.6 y 4.8)

Andres decidió el 22-dic que el frente A también haga estas tres. **No las tomes.** Sigues con la 2.3 (compatibilidad por moto) y te queda la 4.7 (fotos sin uso).

| Tarea | Rama | Zona compartida que toca |
|---|---|---|
| 4.8 archivar y borrar solicitudes | `feat/4.8-archivar-solicitudes` | `packages/shared` y `solicitud.model.ts` (un campo opcional, sin migración) |
| 4.4 clientes con descarga a Excel | `feat/4.4-clientes` | `packages/shared`, `app.ts` y `PanelApp.tsx` |
| 4.6 crear y borrar familias | `feat/4.6-familias` | `packages/shared`, `familia.model.ts` y una línea de `producto.model.ts` |

**Ojo con la 2.3a:** la 4.6 cambia el campo `categoria` de `producto.model.ts`, porque las familias dejan de ser una lista fija. No toca `compatibilidad`. Si ya tienes cambios en ese archivo, avisa en el tablero y el frente A se adapta a tu rama.
