# Correos transaccionales

Los correos que la tienda manda a los clientes (y el aviso de pedido pagado a la tienda) viven en
`apps/api/src/modules/correos`. Cada correo sale con dos versiones: **HTML** con el diseño de la marca
y **texto plano** (algunos programas de correo solo muestran esta).

| Archivo | Qué tiene |
|---|---|
| `diseno.ts` | Diseño base común: encabezado rojo `#d41a23` con el nombre y el lema de la tienda, cuerpo por bloques y pie con los datos de contacto. Escapa todo texto en el HTML (`esc`) y solo deja pasar enlaces `http(s)` (`urlSegura`). |
| `tienda.ts` | Datos de la tienda para el encabezado y el pie: salen del contenido del sitio que se edita en el panel (el mismo de `GET /v1/sitio`). Nunca se escriben fijos. |
| `plantilla.ts` | Tipo `Plantilla<D>` y `definirPlantilla()`. |
| `plantillas/pedidos.ts` | Correos de los pedidos. |
| `plantillas/cotizacion.ts` | Correos del despacho cotizado (3.4): `pedido-por-cotizar` y `pedido-cotizado`. |
| `registro.ts` | Registro `id → plantilla` (`PLANTILLAS`) y `armar(id, datos, tienda)`. |
| `avisos-pedidos.ts` | Cuándo sale cada correo de pedido (`creado`, `pagado`, `revisar`, `cambio`) y `CORREO_POR_ESTADO`. |
| `vista-previa.routes.ts` | Vista previa en desarrollo. |

El envío lo hace `apps/api/src/lib/correo.ts` (`Cartero`, SMTP con nodemailer). Si no hay `SMTP_HOST`,
no se envía nada. Un correo que falla nunca hace fallar la respuesta al cliente: queda en el registro.

## Correos que existen hoy

| id | Para | Cuándo |
|---|---|---|
| `pedido-recibido` | cliente | Al crear el pedido: lo recibimos y falta el pago (con la hora a la que vence la reserva). |
| `pedido-pagado` | cliente | Mercado Pago confirma el pago. |
| `pedido-pagado-tienda` | tienda (`AVISO_SOLICITUDES_A`) | Mismo momento, con los datos del cliente y el enlace al panel. |
| `pedido-revisar-tienda` | tienda (`AVISO_SOLICITUDES_A`) | Un pago necesita revisión: reembolso, reclamo, contracargo, segundo pago o monto distinto (3.1c). Una vez por novedad. |
| `pedido-preparando` | cliente | El panel lo pasa a "En preparación". |
| `pedido-despachado` | cliente | El panel lo pasa a "Despachado": empresa, código de seguimiento y botón "Seguir mi envío" si hay enlace. Si es retiro, "listo para retirar" con la dirección y el horario del local. |
| `pedido-entregado` | cliente | El panel lo pasa a "Entregado". |
| `pedido-anulado` | cliente | Se anula en el panel o vence sin pago. Si venció, lo dice en palabras simples; si no, muestra el motivo (si lo hay). Si ya estaba pagado, avisa que lo contactamos para devolver el dinero. Si venció **sin cotizar** (3.4), sale con el motivo `MOTIVO_SIN_COTIZAR` de `avisos-pedidos.ts` (no habla de falta de pago). |
| `pedido-por-cotizar` | cliente | Al crear un pedido con despacho (3.4): lo recibimos, estamos cotizando el despacho y todavía no cobramos nada (con la hora hasta la que guardamos los productos). Reemplaza a `pedido-recibido` en ese caso. |
| `pedido-cotizado` | cliente | "Tu cotización de despacho está lista" (3.4): forma de envío, costo, total, nota de la tienda y botón "Pagar mi pedido" con el enlace privado. Sale al guardar la cotización (`CORREO_POR_ESTADO['pendiente-pago']`). |

Todos los correos al cliente llevan el **enlace privado del pedido**.

El panel puede copiar el texto plano del correo vigente de un pedido y su enlace privado para mandarlos
por WhatsApp (`GET /v1/admin/pedidos/:numero/mensaje`).

Los correos de solicitudes (aviso al dueño) y de recuperación de clave del panel siguen como texto
plano en sus módulos (`solicitudes.routes.ts`, `auth.routes.ts`); se pueden pasar a este registro más
adelante de la misma forma.

## Protección contra abuso (hallazgo M5, 6.1)

- Los correos automáticos que dispara el cliente al crear un pedido ("pedido recibido", "por cotizar" y "anulado por vencer") tienen un tope de **4 por destinatario cada 24 horas** (`modules/correos/tope-destinatario.ts`, colección `envios_correo` con el correo en hash y vencimiento automático). Pasado el tope, el pedido se crea igual pero el correo no sale.
- Los correos que salen por una acción del panel (por ejemplo, la cotización del despacho) no cuentan ni se frenan.
- El saludo usa el primer nombre solo si tiene letras, apóstrofo o guion (hasta 30 caracteres); si no, dice "Hola,". "Pedido recibido" y "por cotizar" no repiten la dirección ni la comuna que escribió el cliente: solo el tipo de entrega y la región.

## Ver los correos (vista previa en desarrollo)

Con la API corriendo en desarrollo (`npm run dev -w @motos360/api`, con `NODE_ENV=development`):

- `http://localhost:4000/v1/dev/correos`: lista de plantillas.
- `http://localhost:4000/v1/dev/correos/pedido-despachado`: el HTML con los datos de ejemplo.
- `http://localhost:4000/v1/dev/correos/pedido-despachado?formato=texto`: el texto plano.

Usa los datos de la tienda de la base local. No envía nada. La ruta **solo existe con
`NODE_ENV=development`**: en producción, en pruebas o sin `NODE_ENV` responde 404 (hay una prueba).

## Agregar un correo nuevo

Ejemplo: "Tu cotización de despacho está lista" (tarea 3.4), con el total y el enlace para pagar.
No hay que tocar ninguna plantilla existente.

**1. Escribe la plantilla** en `plantillas/` (un archivo nuevo, o al final del de su tema):

```ts
// apps/api/src/modules/correos/plantillas/cotizacion.ts
import { formatearPesos } from '@motos360/shared';
import { armarCorreo, primerNombre } from '../diseno';
import { definirPlantilla } from '../plantilla';
import { ENLACE_EJEMPLO, pedidoEjemplo, type DatosPedido } from './pedidos';

export const cotizacionLista = definirPlantilla<DatosPedido & { nota?: string }>({
  descripcion: 'Al cliente, cuando la tienda cotiza el despacho: total y enlace para pagar.',
  para: 'cliente',
  ejemplo: () => ({ pedido: pedidoEjemplo({ costoDespacho: 4990, total: 64970 }), enlace: ENLACE_EJEMPLO }),
  armar: ({ pedido: p, enlace, nota }, t) =>
    armarCorreo(t, `Tu cotización de despacho está lista: pedido ${p.numero}`, {
      titulo: 'Tu cotización de despacho está lista',
      preencabezado: `Total ${formatearPesos(p.total)}. Paga con el enlace de este correo.`,
      saludo: `Hola ${primerNombre(p.cliente.nombre)},`,
      bloques: [
        { tipo: 'tabla', filas: [
          { etiqueta: 'Despacho', valor: formatearPesos(p.costoDespacho) },
          { etiqueta: 'Total', valor: formatearPesos(p.total), fuerte: true },
        ] },
        ...(nota ? [{ tipo: 'parrafo' as const, texto: nota }] : []),
        { tipo: 'boton', texto: 'Pagar mi pedido', url: enlace },
      ],
    }),
});
```

Reglas:

- **No escribas HTML.** Usa los bloques de `diseno.ts`: `parrafo`, `aviso` (recuadro destacado),
  `tabla` (filas etiqueta/valor) y `boton`. `armarCorreo` arma el HTML y el texto plano a la vez y
  escapa todo lo que el cliente escribió (nombre, dirección, notas…).
- Los datos de la tienda (nombre, contacto, dirección, horario) llegan en `t`: **no los escribas fijos**.
- Los enlaces de botón tienen que ser `https://…` (si no, el botón no aparece).
- `ejemplo()` tiene que devolver datos realistas: se usan en la vista previa y en las pruebas.

**2. Súmala al registro** (`registro.ts`) con un id nuevo en minúsculas y guiones:

```ts
export const PLANTILLAS = {
  // ...las que ya están, sin cambios
  'pedido-cotizado': cotizacionLista,
} satisfies Record<string, Plantilla<any>>;
```

Con eso ya aparece en `/v1/dev/correos` y las pruebas generales de `apps/api/tests/correos.test.ts`
comprueban que tiene asunto, HTML con la marca, texto plano y el enlace del pedido.

**3. Mándalo cuando corresponda.** Para un pedido que cambia de estado, basta con sumar el estado a
`CORREO_POR_ESTADO` en `avisos-pedidos.ts` (por ejemplo `'pendiente-pago': 'pedido-cotizado'` cuando
el estado nuevo de la 3.4 exista en `packages/shared`) y llamar `pagos.avisar.cambio(pedido)` donde
cambia el estado. Para otro momento, agrega un aviso nuevo a `crearAvisosPedido` con
`armar('pedido-cotizado', datos, tienda)`.

**4. Prueba** en `tests/correos.test.ts` lo propio de ese correo (qué dice, qué evento lo dispara). En
ese archivo hay una prueba de ejemplo ("se puede agregar un correo nuevo…") que arma justamente la
cotización con el diseño de la marca.
