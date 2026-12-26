/**
 * Pedidos en línea: carro → checkout → pago con Mercado Pago (Checkout Pro) → preparación y despacho.
 *
 * Los precios y el stock nunca se toman del navegador: la API los lee del catálogo al crear el pedido.
 *
 * Checkout mixto (tarea 3.4):
 * - Retiro en el local: el pedido nace en `pendiente-pago` y se paga de inmediato con Mercado Pago.
 * - Despacho: el pedido nace en `por-cotizar`, sin cobro y con el stock reservado (plazo
 *   `horasParaCotizar`). Quien tiene `pedidos.cotizar` ingresa el costo, la forma de envío y una nota
 *   (cotizacionSchema); el pedido pasa a `pendiente-pago` y el cliente recibe el total y el enlace para pagar.
 * - "Envío por pagar en destino" (si la tienda lo activa): el cliente paga ahora solo los productos y el
 *   envío al recibir; el pedido va directo a `pendiente-pago`.
 *
 * Documento tributario manual (tarea 3.5A): el cliente puede pedir factura (`factura`, datosFacturaSchema);
 * la boleta, la factura o la nota de crédito que se emiten en el sistema del local se registran en el pedido.
 */
import { z } from 'zod';
import { datosFacturaSchema, registroDocumentoSchema, type DatosFactura, type DocumentoTributario, type TipoDocumentoTributario } from './factura';
import { REGIONES_CHILE } from './regiones';
import { rutValido } from './rut';
import { limpiarTexto } from './validacion';
import { MAX_LINEAS_PEDIDO, MAX_UNIDADES_POR_PRODUCTO } from './limites-pedido';

export { REGIONES_CHILE, type RegionChile } from './regiones';

/** Cómo recibe el cliente el pedido en el checkout (desde la 3.4). */
export const FORMAS_ENTREGA = ['retiro', 'despacho'] as const;
export type FormaEntrega = (typeof FORMAS_ENTREGA)[number];

/**
 * Tipo de entrega guardado en el pedido. `rm` y `regiones` son los despachos con tarifa fija de antes
 * de la 3.4: quedan en los pedidos antiguos, y si los manda una tienda con la versión anterior en caché
 * la API los trata como `despacho` (por cotizar).
 */
export const TIPOS_DESPACHO = ['retiro', 'despacho', 'rm', 'regiones'] as const;
export type TipoDespacho = (typeof TIPOS_DESPACHO)[number];

/** true si el pedido se despacha (todo lo que no es retiro en el local). */
export const esDespacho = (tipo: TipoDespacho) => tipo !== 'retiro';

export const ESTADOS_PEDIDO = ['por-cotizar', 'pendiente-pago', 'pagado', 'preparando', 'despachado', 'entregado', 'cancelado'] as const;
export type EstadoPedido = (typeof ESTADOS_PEDIDO)[number];

/** Cómo se lee cada estado en la tienda y en el panel. */
export const NOMBRE_ESTADO_PEDIDO: Record<EstadoPedido, string> = {
  'por-cotizar': 'Cotizando el despacho',
  'pendiente-pago': 'Esperando el pago',
  pagado: 'Pagado',
  preparando: 'En preparación',
  despachado: 'Despachado',
  entregado: 'Entregado',
  cancelado: 'Cancelado',
};

/**
 * A qué estados puede pasar el panel desde cada uno (PATCH del pedido). El pago lo marca Mercado Pago
 * y la cotización (por-cotizar → pendiente-pago) tiene su propia acción con el permiso pedidos.cotizar.
 */
export const SIGUIENTES_ESTADOS: Record<EstadoPedido, EstadoPedido[]> = {
  'por-cotizar': ['cancelado'],
  'pendiente-pago': ['cancelado'],
  pagado: ['preparando', 'despachado', 'entregado', 'cancelado'],
  preparando: ['despachado', 'entregado', 'cancelado'],
  despachado: ['entregado'],
  entregado: [],
  cancelado: [],
};

/** Estados a los que un pedido pagado no puede pasar sin su boleta o factura registrada (3.5A). */
export const ESTADOS_QUE_EXIGEN_DOCUMENTO: readonly EstadoPedido[] = ['despachado', 'entregado'];

const texto = (min: number, max: number, msg: string) => z.string().transform(limpiarTexto).pipe(z.string().min(min, msg).max(max));


export const nuevoPedidoSchema = z
  .object({
    items: z
      .array(z.object({ productoId: z.string().trim().min(1).max(120), cantidad: z.number().int().min(1).max(MAX_UNIDADES_POR_PRODUCTO) }).strict())
      .min(1, 'El carro está vacío')
      .max(MAX_LINEAS_PEDIDO, `Máximo ${MAX_LINEAS_PEDIDO} productos distintos por pedido`),
    cliente: z
      .object({
        nombre: texto(3, 80, 'Escribe tu nombre y apellido'),
        email: z.string().trim().toLowerCase().email('Escribe un correo válido').max(160),
        telefono: z.string().trim().regex(/^\+?[\d\s]{8,16}$/, 'Escribe un teléfono válido, por ejemplo +56 9 1234 5678'),
        rut: z.string().trim().max(14).optional().refine((r) => !r || rutValido(r), 'El RUT no es válido'),
      })
      .strict(),
    despacho: z
      .object({
        tipo: z.enum(TIPOS_DESPACHO),
        direccion: texto(0, 120, '').optional(),
        comuna: texto(0, 60, '').optional(),
        region: z.enum(REGIONES_CHILE, { error: 'Elige la región' }).optional(),
        notas: texto(0, 300, '').optional(),
        /** "Envío por pagar en destino": el cliente paga ahora los productos y el envío al recibir (solo si la tienda lo ofrece). */
        porPagarEnDestino: z.boolean().optional(),
      })
      .strict()
      .superRefine((d, ctx) => {
        if (d.tipo === 'retiro') {
          if (d.porPagarEnDestino) ctx.addIssue({ code: 'custom', path: ['porPagarEnDestino'], message: 'El envío por pagar es solo para despacho' });
          return;
        }
        if (!d.direccion || d.direccion.length < 5) ctx.addIssue({ code: 'custom', path: ['direccion'], message: 'Escribe la dirección de entrega' });
        if (!d.comuna || d.comuna.length < 3) ctx.addIssue({ code: 'custom', path: ['comuna'], message: 'Escribe la comuna' });
        if ((d.tipo === 'despacho' || d.tipo === 'regiones') && !d.region) ctx.addIssue({ code: 'custom', path: ['region'], message: 'Elige la región' });
        if (d.tipo === 'regiones' && d.region === 'Metropolitana de Santiago')
          ctx.addIssue({ code: 'custom', path: ['region'], message: 'Para la Región Metropolitana elige "Despacho en la RM"' });
      }),
    /** "Necesito factura" (3.5A): datos de la empresa. Sin esto el pedido lleva boleta. */
    factura: datosFacturaSchema.optional(),
    /** El cliente conversó con el asistente antes de comprar (4.13). Solo sí o no: no dice qué conversación. */
    conAsistente: z.boolean().optional(),
    aceptaTerminos: z.literal(true, { message: 'Debes aceptar los términos y condiciones' }),
    /** Trampa para bots: un humano lo deja vacío. */
    sitioWeb: z.string().max(200).optional(),
  })
  .strict();
export type NuevoPedido = z.infer<typeof nuevoPedidoSchema>;

export interface LineaPedido {
  productoId: string;
  nombre: string;
  sku?: string;
  imagen: string;
  precioUnitario: number;
  cantidad: number;
  subtotal: number;
}

export interface SeguimientoDespacho {
  empresa: string;
  codigo: string;
  url?: string;
}

/* ---------- Cotización del despacho (3.4) ---------- */

export const MAX_COSTO_ENVIO = 1_000_000;

/** Lo que ingresa en el panel quien tiene pedidos.cotizar. Quién y cuándo los pone la API. */
export const cotizacionSchema = z
  .object({
    /** Costo del envío en pesos (0 = envío gratis). */
    costo: z
      .number({ error: 'El costo debe ser un número' })
      .int('El costo debe ser un número entero en pesos')
      .min(0, 'El costo no puede ser negativo')
      .max(MAX_COSTO_ENVIO, 'El costo es demasiado alto'),
    /** Empresa y modalidad, por ejemplo "Starken a domicilio". */
    forma: texto(2, 80, 'Escribe la forma de envío, por ejemplo "Starken a domicilio"'),
    /** Nota para el cliente (sale en el correo), por ejemplo el plazo de entrega. */
    nota: texto(0, 500, '').optional(),
  })
  .strict();
export type Cotizacion = z.infer<typeof cotizacionSchema>;

/** Cotización guardada en el pedido. */
export interface CotizacionDespacho extends Cotizacion {
  /** Correo de quien cotizó. */
  por: string;
  /** Fecha y hora ISO. */
  en: string;
}

/** Lo que ve el cliente de su pedido (con el enlace privado que recibe por correo). */
export interface PedidoPublico {
  numero: string;
  estado: EstadoPedido;
  creadoEn: string;
  lineas: LineaPedido[];
  subtotal: number;
  /** Costo del despacho en el total (el cotizado, desde la 3.4). 0 mientras está por cotizar. */
  costoDespacho: number;
  /** El envío se paga al recibir ("envío por pagar en destino"). */
  despachoPorPagar: boolean;
  total: number;
  despacho: { tipo: TipoDespacho; direccion?: string; comuna?: string; region?: string };
  cliente: { nombre: string; email: string };
  pago: { metodo: 'mercadopago'; estado: string; pagadoEn?: string };
  seguimiento?: SeguimientoDespacho;
  /** Forma de envío, costo y nota de la cotización (sin quién la hizo). */
  cotizacion?: Cotizacion;
  /** true si el cliente pidió factura. */
  pideFactura: boolean;
  /** Enlace para pagar mientras el pedido espera el pago. */
  urlPago?: string;
  /** Mientras el pedido guarda stock (ver RESERVA_POR_ESTADO): si sigue en el mismo estado a esta hora, se anula y el stock vuelve. */
  venceEn?: string;
}

/** Lo que ve el dueño en el panel. */
export interface PedidoAdmin extends PedidoPublico {
  id: string;
  cliente: { nombre: string; email: string; telefono: string; rut?: string };
  despacho: PedidoPublico['despacho'] & { notas?: string };
  pago: PedidoPublico['pago'] & { idPago?: string; detalle?: string; reversa?: ReversaPago };
  historial: { estado: EstadoPedido; en: string; por: string; nota?: string }[];
  nota?: string;
  cotizacion?: CotizacionDespacho;
  /** Datos de factura que dio el cliente ("Necesito factura"). */
  factura?: DatosFactura;
  /** Boletas, facturas y notas de crédito registradas (3.5A). */
  documentos: DocumentoTributario[];
  /** Documento que falta emitir y registrar, si el pedido está pagado y no lo tiene. */
  documentoPendiente?: 'boleta' | 'factura';
  /** Enlace privado del pedido (el mismo de los correos), para copiarlo y mandarlo por WhatsApp. */
  enlace?: string;
  /** Devolución del dinero en Mercado Pago, registrada por el dueño (pedido pagado y anulado). */
  devolucion?: DevolucionRegistrada;
  /** true si el pedido está pagado y anulado y todavía no se registra la devolución del dinero. */
  devolucionPendiente?: boolean;
}

/* ---------- Reembolsos y contracargos que informa Mercado Pago (3.1c) ---------- */

export const SITUACIONES_REVERSA = ['reembolso-total', 'reembolso-parcial', 'mediacion', 'contracargo', 'resuelta'] as const;
export type SituacionReversa = (typeof SITUACIONES_REVERSA)[number];

/** Cómo se lee cada situación en el panel y en los avisos a la tienda. */
export const NOMBRE_REVERSA: Record<SituacionReversa, string> = {
  'reembolso-total': 'Pago devuelto',
  'reembolso-parcial': 'Devuelto en parte',
  mediacion: 'Pago en reclamo',
  contracargo: 'Contracargo',
  resuelta: 'Reclamo resuelto',
};

/**
 * Lo último que informó Mercado Pago sobre un pago ya aprobado. `pago.estado` sigue en `approved` (el
 * pedido se pagó): de eso dependen la boleta y la nota de crédito.
 */
export interface ReversaPago {
  situacion: SituacionReversa;
  /** Pesos devueltos o retenidos hasta ahora (0 si se resolvió). */
  monto: number;
  /** status_detail de Mercado Pago. */
  detalle?: string;
  /** Fecha y hora ISO en que lo supimos. */
  en: string;
}

/** Situaciones en que la tienda ya no tiene el dinero del pedido. */
export const REVERSAS_SIN_DINERO: readonly SituacionReversa[] = ['reembolso-total', 'contracargo'];

export const pagoRevertido = (p: { pago: { reversa?: { situacion: SituacionReversa } } }) => !!p.pago.reversa && REVERSAS_SIN_DINERO.includes(p.pago.reversa.situacion);

/**
 * Estados a los que puede pasar este pedido desde el panel: los de SIGUIENTES_ESTADOS y, si la tienda ya no
 * tiene el dinero (3.1c), solo anularlo mientras los productos sigan en el local (también un retiro "listo
 * para retirar"). Un despacho que ya salió se puede marcar entregado.
 */
export function siguientesEstados(p: { estado: EstadoPedido; despacho: { tipo: TipoDespacho }; pago: { reversa?: { situacion: SituacionReversa } } }): EstadoPedido[] {
  const siguientes = SIGUIENTES_ESTADOS[p.estado];
  if (!pagoRevertido(p) || !siguientes.length || (p.estado === 'despachado' && esDespacho(p.despacho.tipo))) return siguientes;
  return ['cancelado'];
}

/** Nota de crédito al anular un pedido pagado (3.5A). */
const notaCreditoSchema = registroDocumentoSchema.refine((d) => d.tipo === 'nota-credito', {
  path: ['tipo'],
  message: 'Al anular un pedido pagado se registra una nota de crédito',
});

export const cambioPedidoSchema = z
  .object({
    estado: z.enum(ESTADOS_PEDIDO).optional(),
    seguimiento: z
      .object({
        empresa: texto(2, 60, 'Escribe la empresa de despacho'),
        codigo: texto(2, 60, 'Escribe el código de seguimiento'),
        url: z.string().trim().url().max(400).refine((u) => /^https:\/\//.test(u), 'La dirección debe empezar con https://').optional().or(z.literal('').transform(() => undefined)),
      })
      .strict()
      .optional(),
    nota: texto(0, 1000, '').optional(),
    /** Al anular un pedido pagado: la nota de crédito emitida en el sistema del local. */
    notaCredito: notaCreditoSchema.optional(),
  })
  .strict()
  .refine((c) => c.estado || c.seguimiento || c.nota !== undefined, 'No hay cambios')
  .refine((c) => !c.notaCredito || c.estado === 'cancelado', { path: ['notaCredito'], message: 'La nota de crédito se registra al anular el pedido' });
export type CambioPedido = z.infer<typeof cambioPedidoSchema>;

/* ---------- Devolución del dinero de un pedido pagado y anulado (20-dic-2026) ---------- */

/** Fecha AAAA-MM-DD que exista en el calendario. */
const fechaDevolucion = z.string({ error: 'Escribe la fecha de la devolución' }).superRefine((f, ctx) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(f)) {
    ctx.addIssue({ code: 'custom', message: 'Escribe la fecha como AAAA-MM-DD' });
    return;
  }
  const d = new Date(`${f}T00:00:00Z`);
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== f || d.getUTCFullYear() < 2000)
    ctx.addIssue({ code: 'custom', message: 'La fecha de la devolución no es válida' });
});

/**
 * Lo que registra el dueño (permiso pedidos.anular) cuando devolvió el dinero en Mercado Pago.
 * Que el monto no pase del total del pedido lo revisa la API. Quién y cuándo los pone la API.
 */
export const registroDevolucionSchema = z
  .object({
    monto: z
      .number({ error: 'El monto debe ser un número' })
      .int('El monto debe ser un número entero en pesos')
      .min(1, 'El monto debe ser mayor que 0')
      .max(100_000_000, 'El monto es demasiado alto'),
    fecha: fechaDevolucion,
    nota: texto(0, 500, '').optional(),
  })
  .strict();
export type RegistroDevolucion = z.infer<typeof registroDevolucionSchema>;

/** Devolución guardada en el pedido. */
export interface DevolucionRegistrada extends RegistroDevolucion {
  /** Correo de quien la registró. */
  registradoPor: string;
  /** Fecha y hora ISO del registro. */
  registradoEn: string;
}

/**
 * "Devolución pendiente": el pedido se pagó, se anuló y nadie ha registrado que el dinero se devolvió.
 * Se muestra en el pedido y en el dashboard (4.1) hasta que el dueño registra monto y fecha. Si Mercado
 * Pago informó que el dinero ya salió de la tienda (3.1c), no queda nada por devolver.
 */
export function devolucionPendiente(p: { estado: EstadoPedido; pago: { estado: string; reversa?: { situacion: SituacionReversa } }; devolucion?: unknown }): boolean {
  return p.estado === 'cancelado' && p.pago.estado === 'approved' && !p.devolucion && !pagoRevertido(p);
}

/* ---------- Documento tributario del pedido (3.5A) ---------- */

/**
 * Qué documento le falta a un pedido: boleta (o factura si la pidió) cuando el pago está aprobado y el
 * pedido no está anulado, y todavía no tiene ninguna registrada. null si no le falta nada.
 */
export function documentoPendiente(p: {
  estado: EstadoPedido;
  pago: { estado: string };
  factura?: unknown;
  documentos?: readonly { tipo: TipoDocumentoTributario }[];
}): 'boleta' | 'factura' | null {
  if (p.pago.estado !== 'approved' || p.estado === 'cancelado') return null;
  if ((p.documentos ?? []).some((d) => d.tipo === 'boleta' || d.tipo === 'factura')) return null;
  return p.factura ? 'factura' : 'boleta';
}

/**
 * Costo del despacho con la tarifa fija de antes de la 3.4 (`rm` y `regiones`). Desde la 3.4 el despacho
 * (`despacho`) se cotiza en el panel: aquí cuesta 0 hasta que se cotiza.
 */
export function costoDespacho(tipo: TipoDespacho, subtotal: number, d: { costoRM: number; costoRegiones: number; regionesPorPagar: boolean }, envioGratisMinimo: number) {
  if (tipo === 'retiro' || tipo === 'despacho') return { costo: 0, porPagar: false };
  if (tipo === 'rm') return { costo: envioGratisMinimo > 0 && subtotal >= envioGratisMinimo ? 0 : d.costoRM, porPagar: false };
  return d.regionesPorPagar ? { costo: 0, porPagar: true } : { costo: d.costoRegiones, porPagar: false };
}
