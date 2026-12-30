/** Suma en los contadores por día de las estadísticas (4.13). */
import { crearLogger } from '../../lib/logger';
import { fechaLocal } from '../../lib/zona-horaria';
import { ConteoModel, type TipoContador } from './medicion.model';

export interface Suma {
  tipo: TipoContador;
  clave: string;
  n?: number;
  sinResultados?: boolean;
}

/**
 * Claves distintas por tipo y día. La tienda es pública: sin este tope, alguien podría llenar la base mandando
 * páginas o búsquedas inventadas. Con el tope lleno, lo que ya se estaba contando sigue sumando.
 */
export const MAX_CLAVES_DIA = 3000;

const log = crearLogger('warn', false);
const repetida = (e: unknown) => (e as { code?: number })?.code === 11000;

async function sumar({ tipo, clave, n = 1, sinResultados }: Suma, ahora: Date) {
  const dia = fechaLocal(ahora);
  const _id = `${dia}|${tipo}|${clave}`;
  const $inc = { n, ...(sinResultados ? { sinResultados: n } : {}) };
  const r = await ConteoModel.updateOne({ _id }, { $inc });
  if (r.matchedCount) return;
  if ((await ConteoModel.countDocuments({ tipo, dia }).limit(MAX_CLAVES_DIA)) >= MAX_CLAVES_DIA) return;
  try {
    await ConteoModel.updateOne({ _id }, { $inc, $setOnInsert: { dia, tipo, clave, creadoEn: ahora } }, { upsert: true });
  } catch (e) {
    // Otra solicitud lo creó en el mismo instante: ahora sí existe
    if (!repetida(e)) throw e;
    await ConteoModel.updateOne({ _id }, { $inc });
  }
}

/** Suma todo. Una falla al contar nunca corta lo que el cliente está haciendo: solo queda en el log. */
export async function contar(sumas: Suma[], ahora = new Date()) {
  const r = await Promise.allSettled(sumas.map((s) => sumar(s, ahora)));
  for (const x of r) if (x.status === 'rejected') log.warn({ err: x.reason }, 'No se pudo sumar en las estadísticas');
}
