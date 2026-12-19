/**
 * Pedidos en línea: carro → checkout → pago con Mercado Pago (Checkout Pro) → preparación y despacho.
 *
 * Los precios y el stock nunca se toman del navegador: la API los lee del catálogo al crear el pedido.
 */
import { z } from 'zod';
import { limpiarTexto } from './validacion';

export const TIPOS_DESPACHO = ['retiro', 'rm', 'regiones'] as const;
export type TipoDespacho = (typeof TIPOS_DESPACHO)[number];

export const ESTADOS_PEDIDO = ['pendiente-pago', 'pagado', 'preparando', 'despachado', 'entregado', 'cancelado'] as const;
export type EstadoPedido = (typeof ESTADOS_PEDIDO)[number];

/** Cómo se lee cada estado en la tienda y en el panel. */
export const NOMBRE_ESTADO_PEDIDO: Record<EstadoPedido, string> = {
  'pendiente-pago': 'Esperando el pago',
  pagado: 'Pagado',
  preparando: 'En preparación',
  despachado: 'Despachado',
  entregado: 'Entregado',
  cancelado: 'Cancelado',
};

/** A qué estados puede pasar el dueño desde cada uno. El pago lo marca Mercado Pago. */
export const SIGUIENTES_ESTADOS: Record<EstadoPedido, EstadoPedido[]> = {
  'pendiente-pago': ['cancelado'],
  pagado: ['preparando', 'despachado', 'entregado', 'cancelado'],
  preparando: ['despachado', 'entregado', 'cancelado'],
  despachado: ['entregado'],
  entregado: [],
  cancelado: [],
};

export const REGIONES_CHILE = [
  'Arica y Parinacota', 'Tarapacá', 'Antofagasta', 'Atacama', 'Coquimbo', 'Valparaíso', 'Metropolitana de Santiago',
  "Libertador General Bernardo O'Higgins", 'Maule', 'Ñuble', 'Biobío', 'La Araucanía', 'Los Ríos', 'Los Lagos',
  'Aysén del General Carlos Ibáñez del Campo', 'Magallanes y de la Antártica Chilena',
] as const;

const texto = (min: number, max: number, msg: string) => z.string().transform(limpiarTexto).pipe(z.string().min(min, msg).max(max));

/** RUT chileno con dígito verificador (12.345.678-5). */
export function rutValido(rut: string) {
  const limpio = rut.replace(/[.\s-]/g, '').toUpperCase();
  if (!/^\d{7,8}[\dK]$/.test(limpio)) return false;
  const cuerpo = limpio.slice(0, -1);
  let suma = 0;
  let mult = 2;
  for (let i = cuerpo.length - 1; i >= 0; i--) {
    suma += Number(cuerpo[i]) * mult;
    mult = mult === 7 ? 2 : mult + 1;
  }
  const dv = 11 - (suma % 11);
  return limpio.at(-1) === (dv === 11 ? '0' : dv === 10 ? 'K' : String(dv));
}

export const MAX_UNIDADES_POR_PRODUCTO = 20;
export const MAX_LINEAS_PEDIDO = 30;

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
        region: z.enum(REGIONES_CHILE).optional(),
        notas: texto(0, 300, '').optional(),
      })
      .strict()
      .superRefine((d, ctx) => {
        if (d.tipo === 'retiro') return;
        if (!d.direccion || d.direccion.length < 5) ctx.addIssue({ code: 'custom', path: ['direccion'], message: 'Escribe la dirección de entrega' });
        if (!d.comuna || d.comuna.length < 3) ctx.addIssue({ code: 'custom', path: ['comuna'], message: 'Escribe la comuna' });
        if (d.tipo === 'regiones' && !d.region) ctx.addIssue({ code: 'custom', path: ['region'], message: 'Elige la región' });
        if (d.tipo === 'regiones' && d.region === 'Metropolitana de Santiago')
          ctx.addIssue({ code: 'custom', path: ['region'], message: 'Para la Región Metropolitana elige "Despacho en la RM"' });
      }),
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

/** Lo que ve el cliente de su pedido (con el enlace privado que recibe por correo). */
export interface PedidoPublico {
  numero: string;
  estado: EstadoPedido;
  creadoEn: string;
  lineas: LineaPedido[];
  subtotal: number;
  costoDespacho: number;
  /** El despacho a regiones se paga al recibir (por pagar), si así está configurado. */
  despachoPorPagar: boolean;
  total: number;
  despacho: { tipo: TipoDespacho; direccion?: string; comuna?: string; region?: string };
  cliente: { nombre: string; email: string };
  pago: { metodo: 'mercadopago'; estado: string; pagadoEn?: string };
  seguimiento?: SeguimientoDespacho;
  /** Enlace para pagar mientras el pedido espera el pago. */
  urlPago?: string;
  /** Si no se paga antes de esta hora, el pedido se anula y el stock vuelve. */
  venceEn?: string;
}

/** Lo que ve el dueño en el panel. */
export interface PedidoAdmin extends PedidoPublico {
  id: string;
  cliente: { nombre: string; email: string; telefono: string; rut?: string };
  despacho: PedidoPublico['despacho'] & { notas?: string };
  pago: PedidoPublico['pago'] & { idPago?: string; detalle?: string };
  historial: { estado: EstadoPedido; en: string; por: string; nota?: string }[];
  nota?: string;
}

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
  })
  .strict()
  .refine((c) => c.estado || c.seguimiento || c.nota !== undefined, 'No hay cambios');
export type CambioPedido = z.infer<typeof cambioPedidoSchema>;

/** Costo del despacho según la configuración del sitio (en pesos). */
export function costoDespacho(tipo: TipoDespacho, subtotal: number, d: { costoRM: number; costoRegiones: number; regionesPorPagar: boolean }, envioGratisMinimo: number) {
  if (tipo === 'retiro') return { costo: 0, porPagar: false };
  if (tipo === 'rm') return { costo: envioGratisMinimo > 0 && subtotal >= envioGratisMinimo ? 0 : d.costoRM, porPagar: false };
  return d.regionesPorPagar ? { costo: 0, porPagar: true } : { costo: d.costoRegiones, porPagar: false };
}
