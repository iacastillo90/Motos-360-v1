# Propuesta de redacción: "Despacho y retiro" (para la revisión del abogado, tarea 7.1)

**Estado:** propuesta. El texto publicado **no se cambió** (decisión del dueño del 20-dic-2026). Se edita en el panel → Sitio → Páginas legales → Términos, cuando el abogado lo apruebe.

## Por qué hace falta

Con el checkout mixto (3.4, PR #51 y #55) el costo del despacho ya no se muestra antes de crear el pedido: el cliente pide, la tienda cotiza el envío y el cliente recibe el total por correo antes de pagar. El párrafo vigente dice otra cosa.

**Texto vigente** (semilla `apps/api/src/seed/datos/sitio.json`, sección "Despacho y retiro"):

> Puedes retirar gratis en el local o pedir despacho a todo Chile. El costo depende de la región y se muestra antes de pagar. En la Región Metropolitana el despacho es gratis sobre {{envioGratis}}.
>
> Las motos 0 km se entregan en el local, con su documentación al día.

## Redacción propuesta

> **Retiro en el local.** Puedes retirar gratis en {{direccion}}, {{region}}. Pagas al confirmar el pedido con Mercado Pago y te avisamos por correo cuando esté listo para retirar.
>
> **Despacho a todo Chile.** Si eliges despacho, el pedido queda reservado sin pago mientras cotizamos el envío. En un plazo máximo de {{horasCotizar}} horas te enviamos por correo el costo del envío, la forma de despacho y el total a pagar. No se cobra nada hasta que aceptes ese total y pagues con el enlace del correo.
>
> **Plazo para pagar.** Una vez enviada la cotización, tienes {{horasPagar}} horas para pagar. Si no pagas en ese plazo, o si no alcanzamos a cotizar a tiempo, el pedido se anula solo, sin costo para ti, y los productos vuelven a estar disponibles.
>
> **Envío gratis.** En la Región Metropolitana el despacho es gratis en compras sobre {{envioGratis}}; en ese caso la cotización indica envío $0.
>
> **Seguimiento.** Cuando despachamos, te enviamos el número de seguimiento y el enlace de la empresa de transporte.
>
> Las motos 0 km se entregan en el local, con su documentación al día.

## Puntos para que el abogado confirme

1. **Precio informado antes del pago (Ley 19.496, art. 12 A y 32).** La propuesta asume que basta con informar el total antes del pago (no antes de crear el pedido), porque el pedido sin pagar no obliga al cliente. Confirmar.
2. **Derecho a retracto.** Si el cliente se retracta, ¿se le devuelve también el costo del despacho de ida? Hoy el texto de retracto dice "te devolvemos lo pagado".
3. **"Envío por pagar en destino"** existe como opción en el panel y está apagada. Si el dueño la enciende, hace falta un párrafo que diga que el envío se paga al recibir y quién fija ese monto.
4. **Envío gratis.** El sistema no lo aplica solo: quien cotiza debe poner $0 cuando corresponde. Si el texto lo promete, la tienda debe cumplirlo siempre.
5. **Medios de pago.** La sección "Medios de pago" vigente nombra Webpay Plus y transferencia, pero el checkout de la tienda solo cobra con Mercado Pago. No es parte de este párrafo, pero conviene corregirla en la misma revisión.

## Variables del texto

`{{direccion}}`, `{{region}}` y `{{envioGratis}}` ya existen. `{{horasCotizar}}` y `{{horasPagar}}` **no existen todavía**: si se aprueba esta redacción, hay que agregarlas a `VARIABLES_TEXTO` (`packages/shared/src/variables-sitio.ts`), sacadas de `tienda.horasParaCotizar` y `tienda.horasParaPagar`, para que el texto siga a lo que el dueño configure en el panel. Mientras no existan, se pueden escribir los números a mano (hoy 24 h para cotizar y 2 h para pagar).
