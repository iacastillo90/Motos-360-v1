/** Lo que manda la tienda (POST /v1/medicion): revisa cada evento, lo limpia y lo suma en el día. */
import { z } from 'zod';
import { ZONAS_TIENDA, type ZonaTienda } from '@motos360/shared';
import { normalizar, quitarDatosPersonales } from '../asistente/texto';
import { contar, type Suma } from './contador.service';
import { DURACION_VISITA_MS, PresenciaModel } from './medicion.model';

const slug = z.string().regex(/^[a-z0-9][a-z0-9-]{0,118}$/i);

/** El esquema vive aquí y no en packages/shared: la tienda no puede cargar zod en el JS inicial (lib/medicion.ts). */
export const medicionSchema = z
  .object({
    /** Al azar, nuevo en cada visita. */
    visita: z.string().regex(/^[a-f0-9]{32}$/),
    eventos: z
      .array(
        z.discriminatedUnion('t', [
          z.object({ t: z.literal('pagina'), ruta: z.string().max(200).regex(/^\/[\w\-/%.]*$/) }).strict(),
          z.object({ t: z.literal('producto'), id: slug }).strict(),
          z.object({ t: z.literal('carro'), id: slug }).strict(),
          z.object({ t: z.literal('whatsapp'), id: slug }).strict(),
          z.object({ t: z.literal('busqueda'), texto: z.string().max(80), resultados: z.number().int().min(0) }).strict(),
          z.object({ t: z.literal('zona'), id: z.string().max(40), n: z.number().int().min(1).max(50) }).strict(),
        ]),
      )
      .max(30),
  })
  .strict();
export type Medicion = z.infer<typeof medicionSchema>;

/** Las fichas y los pedidos se juntan en una sola página: qué producto fue se cuenta aparte, y el número del pedido no se guarda. */
export function paginaDe(ruta: string) {
  const limpia = ruta.toLowerCase().replace(/\/+$/, '') || '/';
  if (/^\/(producto|pedido)(\/|$)/.test(limpia)) return `/${limpia.split('/')[1]}`;
  if (/^\/motos\/./.test(limpia)) return '/motos/ficha';
  return limpia.slice(0, 120);
}

function sumaDe(e: Medicion['eventos'][number]): Suma | null {
  switch (e.t) {
    case 'pagina':
      return { tipo: 'pagina', clave: paginaDe(e.ruta) };
    case 'busqueda': {
      // Alguien puede escribir su correo o teléfono en el buscador: se quita antes de guardar
      const clave = normalizar(quitarDatosPersonales(e.texto).replace(/\[(correo|tarjeta|rut|telefono)\]/g, ' ')).slice(0, 60).trim();
      return clave.length < 2 ? null : { tipo: 'busqueda', clave, sinResultados: e.resultados === 0 };
    }
    case 'zona':
      return Object.hasOwn(ZONAS_TIENDA, e.id) ? { tipo: 'zona', clave: e.id as ZonaTienda, n: e.n } : null;
    default:
      return { tipo: e.t, clave: e.id };
  }
}

/** Anota que la visita sigue abierta. true si es una visita nueva (o volvió después de 30 minutos). */
async function anotarPresencia(visita: string, ahora: Date) {
  try {
    const antes = await PresenciaModel.findOneAndUpdate({ _id: visita }, { $set: { vistaEn: ahora } }, { upsert: true, returnDocument: 'before' }).lean();
    return !antes || ahora.getTime() - antes.vistaEn.getTime() > DURACION_VISITA_MS;
  } catch (e) {
    // Dos envíos de la misma visita a la vez: el otro ya la contó
    if ((e as { code?: number })?.code === 11000) return false;
    throw e;
  }
}

/** Sin eventos es solo el aviso de que la página sigue abierta (para "en línea"). */
export async function registrarMedicion(m: Medicion, ahora = new Date()) {
  const nueva = await anotarPresencia(m.visita, ahora);
  await contar([...(nueva ? [{ tipo: 'visita' as const, clave: 'total' }] : []), ...m.eventos.map(sumaDe).filter((s) => s !== null)], ahora);
}
