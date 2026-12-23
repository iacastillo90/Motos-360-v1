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

## Mejoras del panel (4.4, 4.6 y 4.8): ya están hechas

Andres decidió el 22-dic que el frente A también hiciera estas tres. Ya están en `integracion` (#104, #105 y #106): **no las tomes**. Sigues con la 2.3 (compatibilidad por moto) y la 4.7 (fotos sin uso) la tomó el frente A el 23-dic, ver abajo. Actualiza tu rama antes de seguir.

**Lo que te afecta:**

- **Las familias ya no son una lista fija.** `FamiliaId` es `string` y `FAMILIA_IDS` ya no existe. Para validar el formato usa `familiaIdSchema`, y para saber si la familia existe, `existeFamilia` (`catalogo.service.ts`). `FAMILIAS_BASE` son las tres de origen, que no se pueden borrar.
- `producto.model.ts` y `familia.model.ts` perdieron el `enum` de las familias. `compatibilidad` no se tocó.
- Si agregas una página a la tienda, suma su dirección a `RUTAS_RESERVADAS` (`packages/shared/src/tipos.ts`), para que nadie cree una familia con esa misma dirección.
- Permisos nuevos, solo del dueño: `clientes.ver` y `solicitudes.borrar`.
- Las solicitudes tienen un campo opcional `archivadaEn`. Si las cuentas o listas en un reporte, usa `ACTIVAS` (`solicitudes.service.ts`) para dejar fuera las archivadas.
- La lista de clientes no tiene colección propia: `modules/clientes` la arma con los pedidos y las solicitudes. Sirve de base para la 8B.1.

## Fotos sin uso (4.7): la tomó el frente A

Andres lo decidió el 23-dic. Está en el #128: **no la tomes**. Lo que te afecta:

- Si guardas una foto en una pantalla o un modelo nuevo, llama a `reservarFotos(nuevo, actual)` (`modules/fotos/fotos.service.ts`) antes de escribir. La limpieza busca usos en toda la base, así que no hay que registrar el campo en ninguna lista.
- Permiso nuevo, solo del dueño: `fotos.limpiar`.
- Cómo funciona: [`docs/PANEL.md`](../PANEL.md#fotos-sin-uso-47).
