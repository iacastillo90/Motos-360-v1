import { z } from 'zod';
import { ocultarTokenUrl, type Logger } from '../../lib/logger';
import { reportarError } from '../../lib/reportar-error';

/**
 * Reporte de un error del navegador (tarea 6.6). Cuerpo chico y sin datos personales: la tienda
 * manda solo el mensaje, la ruta (sin consulta) y la versión del build. No se guarda en MongoDB,
 * solo va al log (y a la herramienta de errores cuando el dueño elija una).
 *
 * El esquema vive aquí y no en packages/shared porque la tienda no lo usa (no puede cargar zod en
 * el JS inicial): arma el cuerpo a mano en apps/web/src/lib/errores.ts.
 */
export const errorClienteSchema = z
  .object({
    mensaje: z.string().trim().min(1, 'Falta el mensaje').max(300),
    ruta: z.string().trim().max(200).regex(/^\//, 'La ruta debe partir con /'),
    version: z.string().trim().max(60).regex(/^[\w.-]*$/, 'Versión no válida').optional(),
    tipo: z.enum(['error', 'promesa']).optional(),
    pila: z.string().max(1000).optional(),
  })
  .strict();

export type ErrorCliente = z.infer<typeof errorClienteSchema>;

const CORREO = /[\w.+-]+@[\w-]+(\.[\w-]+)+/g;
/** Series largas de dígitos (RUT, teléfonos, tarjetas) por si alguna quedó en un mensaje. */
const DIGITOS = /\d[\d.\s-]{7,}\d/g;

/** Quita lo que podría identificar a alguien o abrir un pedido (correos, números largos, ?t=). */
export function limpiarTexto(texto: string): string {
  return ocultarTokenUrl(texto).replace(CORREO, '[correo]').replace(DIGITOS, '[número]');
}

/** La ruta se guarda sin consulta ni fragmento (la página del pedido lleva su enlace privado en ?t=). */
const soloRuta = (ruta: string) => ruta.split(/[?#]/)[0];

export function registrarErrorCliente(e: ErrorCliente, log: Pick<Logger, 'error'>, idSolicitud?: string) {
  const mensaje = limpiarTexto(e.mensaje);
  const err = Object.assign(new Error(mensaje), { name: 'ErrorTienda', stack: e.pila ? limpiarTexto(e.pila) : `ErrorTienda: ${mensaje}` });
  reportarError(err, {
    log,
    origen: 'tienda',
    idSolicitud,
    extra: { ruta: soloRuta(e.ruta), version: e.version ?? '', tipo: e.tipo ?? 'error' },
  });
}
