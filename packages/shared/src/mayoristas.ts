/**
 * Cliente mayorista con cuenta (Fase 8B). Por ahora solo el modelo: no hay rutas, colección ni pantallas.
 * La solicitud del formulario público /mayoristas sigue siendo `mayoristaSchema` (validacion.ts);
 * al aprobarla (8B.1) el dueño completa estos datos y las condiciones.
 *
 * PRIVACIDAD (8B.5): los precios y condiciones de un mayorista (regla de precio, lista propia,
 * compra mínima, forma de pago) NUNCA se exponen en las rutas públicas de la API, en el prerender
 * de la tienda ni en el MCP. Solo los ve el propio mayorista con su sesión y el panel.
 * Ningún tipo público (Producto, CatalogoPublico, PedidoPublico, ...) debe llevar estos campos.
 */
import { z } from 'zod';
import { type DatosFactura, datosFacturaSchema } from './factura';
import { MAX_PRECIO, limpiarTexto } from './validacion';

export const ESTADOS_MAYORISTA = ['pendiente', 'aprobado', 'suspendido'] as const;
export type EstadoMayorista = (typeof ESTADOS_MAYORISTA)[number];

export const NOMBRE_ESTADO_MAYORISTA: Record<EstadoMayorista, string> = {
  pendiente: 'Pendiente de aprobación',
  aprobado: 'Aprobado',
  suspendido: 'Suspendido',
};

/** Solo un mayorista aprobado puede ingresar y comprar con sus condiciones. */
export const mayoristaPuedeComprar = (estado: EstadoMayorista) => estado === 'aprobado';

/* ---------- Condiciones comerciales ---------- */

export const MAX_DESCUENTO_MAYORISTA = 90;

/**
 * Regla de precio (8B.3):
 * - porcentaje: descuento sobre el precio normal del catálogo (10 = 10 % menos).
 * - lista: lista de precios propia (preferir la del sistema de inventario del local si la tiene, 2.5).
 */
export const reglaPrecioMayoristaSchema = z.discriminatedUnion(
  'tipo',
  [
    z
      .object({
        tipo: z.literal('porcentaje'),
        descuento: z
          .number({ error: 'El descuento debe ser un número' })
          .positive('El descuento debe ser mayor que 0')
          .max(MAX_DESCUENTO_MAYORISTA, `El descuento no puede pasar de ${MAX_DESCUENTO_MAYORISTA} %`)
          .refine((n) => Number.isInteger(n * 10), 'Usa como máximo un decimal en el descuento'),
      })
      .strict(),
    z
      .object({
        tipo: z.literal('lista'),
        listaId: z.string({ error: 'Elige la lista de precios' }).regex(/^[a-z0-9][a-z0-9-]{0,59}$/, 'Lista de precios no válida'),
      })
      .strict(),
  ],
  { error: 'Elige la regla de precio: porcentaje o lista propia' },
);
export type ReglaPrecioMayorista = z.infer<typeof reglaPrecioMayoristaSchema>;

export const FORMAS_PAGO_MAYORISTA = ['mercadopago', 'transferencia', 'credito'] as const;
export type FormaPagoMayorista = (typeof FORMAS_PAGO_MAYORISTA)[number];

export const NOMBRE_FORMA_PAGO_MAYORISTA: Record<FormaPagoMayorista, string> = {
  mercadopago: 'Mercado Pago',
  transferencia: 'Transferencia bancaria',
  credito: 'Crédito (pago a plazo)',
};

export const MAX_DIAS_CREDITO = 120;

export const condicionesMayoristaSchema = z
  .object({
    reglaPrecio: reglaPrecioMayoristaSchema,
    /** Monto mínimo de cada pedido en pesos (0 = sin mínimo). */
    compraMinima: z
      .number({ error: 'La compra mínima debe ser un número' })
      .int('La compra mínima debe ser un número entero en pesos')
      .min(0, 'La compra mínima no puede ser negativa')
      .max(MAX_PRECIO, 'La compra mínima es demasiado alta'),
    formasPago: z
      .array(z.enum(FORMAS_PAGO_MAYORISTA, { error: 'Forma de pago no válida' }))
      .min(1, 'Elige al menos una forma de pago')
      .refine((l) => new Set(l).size === l.length, 'Hay formas de pago repetidas'),
    /** Plazo del crédito en días; obligatorio solo si se permite el pago a crédito. */
    diasCredito: z
      .number({ error: 'Los días de crédito deben ser un número' })
      .int('Los días de crédito deben ser un número entero')
      .min(1, 'Los días de crédito deben ser al menos 1')
      .max(MAX_DIAS_CREDITO, `Los días de crédito no pueden pasar de ${MAX_DIAS_CREDITO}`)
      .optional(),
  })
  .strict()
  .superRefine((c, ctx) => {
    const credito = c.formasPago.includes('credito');
    if (credito && c.diasCredito == null) ctx.addIssue({ code: 'custom', path: ['diasCredito'], message: 'Indica los días de crédito' });
    if (!credito && c.diasCredito != null) ctx.addIssue({ code: 'custom', path: ['diasCredito'], message: 'Los días de crédito solo van con el pago a crédito' });
  });
export type CondicionesMayorista = z.infer<typeof condicionesMayoristaSchema>;

/* ---------- Cliente mayorista ---------- */

/**
 * Lo que guarda el dueño en el panel al aprobar o editar un mayorista. Incluye los datos de factura
 * (RUT, razón social, giro, dirección) porque sus pedidos siempre llevan factura (8B.4).
 * El correo es el de ingreso con enlace mágico (8B.2), por eso se guarda en minúsculas.
 */
export const clienteMayoristaSchema = datosFacturaSchema
  .extend({
    contacto: z.string({ error: 'Escribe el nombre del contacto' }).transform(limpiarTexto).pipe(z.string().min(3, 'Escribe el nombre del contacto').max(80, 'El nombre es muy largo (máximo 80 caracteres)')),
    email: z.string({ error: 'Escribe un correo válido' }).trim().toLowerCase().email('Escribe un correo válido').max(160, 'El correo es muy largo'),
    telefono: z.string({ error: 'Escribe un teléfono válido' }).transform(limpiarTexto).pipe(z.string().regex(/^[+0-9 ()-]{8,20}$/, 'Escribe un teléfono válido, por ejemplo +56 9 1234 5678')),
    estado: z.enum(ESTADOS_MAYORISTA, { error: 'Estado no válido' }),
    condiciones: condicionesMayoristaSchema,
  })
  .strict();
export type ClienteMayoristaEntrada = z.input<typeof clienteMayoristaSchema>;
export type ClienteMayoristaDatos = z.infer<typeof clienteMayoristaSchema>;

/** Mayorista guardado, tal como lo ve el panel. Nunca se envía a rutas públicas (8B.5). */
export interface ClienteMayorista extends ClienteMayoristaDatos {
  id: string;
  /** Solicitud de /mayoristas de la que salió, si la hay. */
  solicitudId?: string;
  creadoEn: string;
  actualizadoEn: string;
  /** Correo de quien lo aprobó en el panel. */
  aprobadoPor?: string;
  aprobadoEn?: string;
}

/** Los datos de factura de un mayorista, para su pedido (8B.4). */
export const datosFacturaDeMayorista = (m: ClienteMayoristaDatos): DatosFactura => ({
  rut: m.rut,
  razonSocial: m.razonSocial,
  giro: m.giro,
  direccion: m.direccion,
  comuna: m.comuna,
  region: m.region,
});
