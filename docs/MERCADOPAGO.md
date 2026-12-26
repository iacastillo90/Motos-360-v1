# Mercado Pago: matriz de casos

> Tareas 3.1a (esta matriz), 3.1b (pruebas automáticas), 3.1c (reembolsos y contracargos, hallazgo B10) 3.1d (prueba manual con credenciales TEST en staging) y 3.1e (búsqueda de pagos sin aviso).

## Cómo funciona el cobro

1. La API crea una **preferencia** de Checkout Pro con el total del pedido y su número en `external_reference`. El cliente paga en la página de Mercado Pago.
2. Mercado Pago avisa a `POST /v1/pagos/mercadopago/aviso` (webhook firmado). La API **vuelve a consultar el pago** y solo confía en esa respuesta.
3. Cuando el cliente vuelve a la tienda, esta llama a `POST /v1/pedidos/:numero/verificar`, que hace la misma consulta. Así el pago se confirma aunque el aviso no llegue.
4. Si no pasa ninguna de las dos, una tarea programada **busca el pago** en Mercado Pago (ver [Pagos sin aviso](#pagos-sin-aviso-31e)).

Las tres vías terminan en `aplicarPago` (`apps/api/src/modules/pedidos/pedidos.service.ts`).

**Regla que no se rompe:** solo un pago `approved`, en pesos y por el total exacto deja el pedido pagado, y un pedido pagado tiene su stock descontado. La única excepción es el caso 10, que queda marcado para revisarlo a mano.

## Matriz

Estado: ✅ funciona y tiene prueba. Las pruebas están en `apps/api/tests/mercadopago-matriz.test.ts` `mercadopago-reversas.test.ts` y `pagos-perdidos.test.ts` (con el número del caso), `pedidos.test.ts` y `webhook-secreto.test.ts`, siempre contra un Mercado Pago falso.

| # | Caso | Qué debe pasar | Estado |
|---|---|---|---|
| 1 | Pago aprobado por el total | Pedido `pagado`, sin vencimiento, stock descontado una vez, correo al cliente y a la tienda | ✅ |
| 2 | Pago rechazado | Sigue en `pendiente-pago` con el stock reservado. El cliente puede reintentar con el mismo enlace | ✅ |
| 3 | Rechazado y después aprobado (otro intento) | Queda `pagado` con el número del pago aprobado | ✅ |
| 4 | Pago pendiente o en revisión (`pending`, `in_process`) y después aprobado | Espera sin correo de pago; al aprobarse queda `pagado` | ✅ |
| 5 | Aviso repetido, uno tras otro o varios a la vez | Un solo cambio, un solo par de correos, stock sin tocar de nuevo | ✅ |
| 6 | Aviso atrasado de un intento rechazado, después del aprobado | No cambia nada: el pedido sigue pagado | ✅ |
| 7 | El cliente vuelve a la tienda y el aviso nunca llegó | `verificar` confirma el pago | ✅ |
| 8 | Igual que el 7, pero la reserva venció mientras pagaba | `verificar` también lo confirma, como pago tardío | ✅ |
| 9 | Pago tardío (la reserva venció), con stock | Vuelve a descontar el stock y queda `pagado` | ✅ |
| 10 | Pago tardío sin stock | Queda `pagado` con la nota "ya no queda stock: revisar con el cliente". No se descuenta stock que no existe. La tienda decide: conseguir el producto o devolver el dinero | ✅ |
| 11 | Pago aprobado por otro monto u otra moneda | No queda pagado; nota para revisarlo en Mercado Pago | ✅ |
| 12 | Dos pagos aprobados para el mismo pedido | Sigue pagado con el primero. La tienda ve que hay un segundo pago por devolver | ✅ |
| 13 | Pedido `por-cotizar` | No tiene enlace de pago. Un pago a su nombre no lo deja pagado | ✅ |
| 14 | Despacho cotizado | Solo sirve el pago por productos más despacho | ✅ |
| 15 | Aviso con firma mala o sin firma | 401, sin consultar el pago | ✅ |
| 16 | Mercado Pago no responde al consultar el pago | 500 para que reintente; el pedido no cambia y el reintento lo deja pagado | ✅ |
| 17 | Aviso de un pedido que no existe, o de otro tema | 200, sin efecto | ✅ |
| 18 | Mercado Pago falla al crear el cobro | El pedido se anula y el stock vuelve | ✅ |
| 19 | Reembolso total hecho en Mercado Pago | El pedido lo muestra, se avisa a la tienda y no se puede despachar. No pide registrar la devolución a mano | ✅ |
| 20 | Reembolso parcial (`approved` con `partially_refunded`) | El pedido muestra el monto devuelto y se avisa a la tienda. Se puede despachar | ✅ |
| 21 | Contracargo (`charged_back`) | El pedido lo muestra, se avisa a la tienda y no se puede despachar mientras esté abierto o perdido | ✅ |
| 22 | Mediación (`in_mediation`) | El pedido lo muestra y se avisa a la tienda | ✅ |
| 23 | Contracargo resuelto (`reimbursed`) o pago que vuelve a `approved` | El pedido deja de estar bloqueado y se pide confirmarlo en Mercado Pago | ✅ |
| 24 | Reembolso del pago duplicado (caso 12) | No marca el pedido como devuelto | ✅ |
| 25 | Pago aprobado sin aviso y el cliente no vuelve a la tienda | La búsqueda programada lo encuentra: queda `pagado` antes de vencer, o se recupera como pago tardío si ya se había anulado | ✅ |

La 3.1b corrigió tres fallas que encontraron estas pruebas:

- **Caso 6:** si un rechazo y el pago aprobado llegaban a la vez, el rechazo podía pisar el aprobado.
- **Caso 8:** un cliente que pagaba justo cuando vencía la reserva, sin que llegara el aviso, quedaba cobrado y con el pedido anulado.
- **Caso 12:** un segundo pago del mismo pedido se ignoraba sin avisar a nadie.

En los casos 19 a 23 **el pedido no se anula solo**: puede haber salido del local y, si tiene boleta, anularlo exige la nota de crédito (3.5A). La tienda decide.

## Reembolsos y contracargos (3.1c)

- Se guardan en `pago.reversa` (situación, monto, detalle y fecha). `pago.estado` sigue en `approved`, porque el pedido sí se pagó: de eso dependen la boleta y la nota de crédito.
- La tienda recibe el correo `pedido-revisar-tienda` una vez por novedad. También sale con un segundo pago (caso 12) o un monto distinto (caso 11).
- Con **Pago devuelto** o **Contracargo**, el pedido solo se puede anular. Un despacho que ya salió sí se puede marcar entregado.
- Un pedido devuelto o en contracargo no suma en las ventas del resumen, y un reembolso parcial descuenta lo devuelto.
- Si Mercado Pago ya informó la devolución total, el pedido anulado no queda con "Devolución pendiente".

## Pagos sin aviso (3.1e)

`apps/api/src/modules/pedidos/pagos-perdidos.ts` corre justo antes de cada barrido de vencidos (`PEDIDOS_VENCER_MINUTOS`, 5 por defecto) y pregunta a Mercado Pago por los pagos de cada pedido (`GET /v1/payments/search` por `external_reference`):

- Pedidos en `pendiente-pago` con más de 5 minutos: en cada pasada.
- Pedidos anulados sin pagar que cambiaron en los últimos 3 días: una vez por hora.
- Hasta 200 pedidos de cada grupo por pasada. Tras tres fallas seguidas se detiene y sigue en la próxima.

No necesita variables nuevas ni cambia la base. Cada pago recuperado deja en el log "Pago encontrado sin aviso de Mercado Pago": si se repite, hay que revisar la configuración del webhook.

**Límites:** no busca reembolsos ni contracargos de pedidos ya pagados. Si el cliente o el panel consultan un pedido recién vencido antes de la pasada, se anula y se recupera después como pago tardío.

## Lo que todavía no está cubierto

- **Devolver el dinero desde el panel:** hoy se hace en Mercado Pago y el pedido lo refleja.

## Estados que informa Mercado Pago

| `status` | `status_detail` | Significado |
|---|---|---|
| `approved` | `accredited` | Pago acreditado |
| `approved` | `partially_refunded` | Tiene al menos un reembolso parcial |
| `pending`, `in_process` | varios | Falta pagar o está en revisión |
| `rejected`, `cancelled` | varios | No se cobró |
| `refunded` | `refunded`, `by_admin` | Devuelto completo |
| `in_mediation` | `pending` | Reclamo abierto por el comprador |
| `charged_back` | `in_process`, `settled`, `reimbursed` | Contracargo en curso, dinero retenido, dinero devuelto |

Fuente: [estados de un pago](https://www.mercadopago.com.br/developers/en/docs/checkout-api-payments/response-handling/query-results.md) y [avisos de contracargo](https://www.mercadopago.com.ar/developers/es/docs/checkout-pro-preferences/chargebacks/notifications), revisados el 22-dic-2026.

## Para la prueba manual en staging (3.1d)

Con credenciales TEST, nunca reales. Lo que la simulación no puede asegurar y hay que mirar ahí:

- Repetir los casos 1, 2, 4 y 7 con las tarjetas de prueba.
- Caso 25: pagar con el webhook desactivado, cerrar la página sin volver a la tienda y ver que el pedido queda pagado en la pasada siguiente.
- Hacer un reembolso total y uno parcial desde la cuenta de prueba y confirmar que **llega un aviso** por cada uno. La documentación revisada no lo dice expresamente.
- Activar el tema **Contracargos** en Tus integraciones → Webhooks: llega como `topic_chargebacks_wh`, aparte del tema Pagos.
- La documentación no aclara a quién se le devolvió el dinero en `reimbursed`. Por eso el sistema pide confirmarlo en Mercado Pago.
