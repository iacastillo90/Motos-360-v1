/**
 * Datos de factura y documentos tributarios (tareas 3.5A y 3.7).
 *
 * - Datos de factura: lo que pide el checkout con la opción "Necesito factura" y lo que tiene cada
 *   cliente mayorista (8B.4: los pedidos de mayorista siempre llevan factura).
 * - Documento tributario: lo que registra el vendedor después de emitir la boleta, la factura o la
 *   nota de crédito en el sistema del local (etapa manual 3.5A). Se guarda en el pedido (`documentos`).
 */
import { z } from 'zod';
import { REGIONES_CHILE } from './regiones';
import { rutSchema } from './rut';
import { limpiarTexto } from './validacion';

const texto = (min: number, max: number, msgMin: string, msgMax: string) =>
  z.string({ error: msgMin }).transform(limpiarTexto).pipe(z.string().min(min, msgMin).max(max, msgMax));

/* ---------- Datos de factura ---------- */

/**
 * Dirección tributaria: mismos campos y largos que la dirección de despacho del pedido
 * (nuevoPedidoSchema.despacho), pero aquí los tres son obligatorios.
 */
export const direccionTributariaSchema = {
  direccion: texto(5, 120, 'Escribe la dirección de la empresa', 'La dirección es muy larga (máximo 120 caracteres)'),
  comuna: texto(3, 60, 'Escribe la comuna', 'La comuna es muy larga (máximo 60 caracteres)'),
  region: z.enum(REGIONES_CHILE, { error: 'Elige la región' }),
};

export const datosFacturaSchema = z
  .object({
    /** Se guarda normalizado: "76123456-0". */
    rut: rutSchema,
    razonSocial: texto(3, 120, 'Escribe la razón social', 'La razón social es muy larga (máximo 120 caracteres)'),
    giro: texto(3, 80, 'Escribe el giro de la empresa', 'El giro es muy largo (máximo 80 caracteres)'),
    ...direccionTributariaSchema,
  })
  .strict();
/** Lo que se envía (el RUT puede venir con puntos). */
export type DatosFacturaEntrada = z.input<typeof datosFacturaSchema>;
/** Lo que queda después de validar (RUT normalizado, textos limpios). */
export type DatosFactura = z.infer<typeof datosFacturaSchema>;

/* ---------- Documento tributario ---------- */

export const TIPOS_DOCUMENTO_TRIBUTARIO = ['boleta', 'factura', 'nota-credito'] as const;
export type TipoDocumentoTributario = (typeof TIPOS_DOCUMENTO_TRIBUTARIO)[number];

export const NOMBRE_TIPO_DOCUMENTO: Record<TipoDocumentoTributario, string> = {
  boleta: 'Boleta',
  factura: 'Factura',
  'nota-credito': 'Nota de crédito',
};

/** El documento que corresponde a un pedido pagado: factura si el cliente la pidió, si no boleta. */
export const documentoEsperado = (pideFactura: boolean): 'boleta' | 'factura' => (pideFactura ? 'factura' : 'boleta');

export const MAX_FOLIO = 9_999_999_999;

/** PDF del documento subido al panel (se sube aparte y aquí solo va su dirección). */
export const RUTA_PDF_DOCUMENTO = /^\/v1\/documentos\/[a-f0-9]{24}\.pdf$/;

const folio = z
  .number({ error: 'El folio debe ser un número' })
  .int('El folio debe ser un número entero')
  .min(1, 'El folio debe ser mayor que 0')
  .max(MAX_FOLIO, 'El folio es demasiado largo');

/** Fecha de emisión AAAA-MM-DD, y que exista en el calendario. */
const fechaEmision = z.string({ error: 'Escribe la fecha de emisión' }).superRefine((f, ctx) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(f)) {
    ctx.addIssue({ code: 'custom', message: 'Escribe la fecha como AAAA-MM-DD' });
    return;
  }
  const d = new Date(`${f}T00:00:00Z`);
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== f || d.getUTCFullYear() < 2000)
    ctx.addIssue({ code: 'custom', message: 'La fecha de emisión no es válida' });
});

/**
 * Lo que registra el vendedor en el panel. Quién lo registra y cuándo los pone la API
 * con la sesión, no vienen del navegador.
 * La nota de crédito indica qué boleta o factura anula.
 */
export const registroDocumentoSchema = z
  .object({
    tipo: z.enum(TIPOS_DOCUMENTO_TRIBUTARIO, { error: 'Elige el tipo de documento' }),
    folio,
    fecha: fechaEmision,
    pdf: z.string().regex(RUTA_PDF_DOCUMENTO, 'PDF no válido').optional(),
    referencia: z
      .object({ tipo: z.enum(['boleta', 'factura'], { error: 'Elige el documento que se anula' }), folio })
      .strict()
      .optional(),
  })
  .strict()
  .superRefine((d, ctx) => {
    if (d.tipo === 'nota-credito' && !d.referencia)
      ctx.addIssue({ code: 'custom', path: ['referencia'], message: 'Indica qué boleta o factura anula la nota de crédito' });
    if (d.tipo !== 'nota-credito' && d.referencia)
      ctx.addIssue({ code: 'custom', path: ['referencia'], message: 'Solo la nota de crédito lleva un documento de referencia' });
  });
export type RegistroDocumento = z.infer<typeof registroDocumentoSchema>;

/** Documento tributario guardado (lo que devuelve la API al panel). */
export interface DocumentoTributario extends RegistroDocumento {
  /** Correo de quien lo registró en el panel (o "sistema" cuando lo emita el conector de la 3.5B). */
  registradoPor: string;
  /** Fecha y hora ISO del registro. */
  registradoEn: string;
}
