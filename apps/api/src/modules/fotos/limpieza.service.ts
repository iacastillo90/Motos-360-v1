/**
 * Limpieza manual de fotos sin uso (tarea 4.7). Nunca corre sola: la persona ve la lista en el panel y la confirma.
 *
 * Para no perder una foto en uso:
 * - Se busca en TODAS las colecciones, no en una lista de campos: si mañana otra pantalla guarda fotos, ya queda cubierta.
 *   Cuentan también los productos borrados, los valores originales ("Restaurar original") y los pedidos antiguos.
 * - Los dos tamaños van juntos: basta que se use uno para conservar ambos.
 * - Lo subido o asignado hace menos de DIAS_GRACIA_FOTOS no se toca (puede estar en un formulario sin guardar).
 * - Al borrar se revisa todo de nuevo, con las fotos marcadas para que nadie las asigne mientras tanto (ver reservarFotos).
 */
import mongoose from 'mongoose';
import { DIAS_GRACIA_FOTOS, MAX_FOTOS_LIMPIEZA, type FotoSinUso, type FotosSinUso } from '@motos360/shared';
import { ErrorHttp } from '../../lib/errores';
import { bucket, PATRON_NOMBRE, rutaFoto } from './fotos.service';

/** El registro nombra cada foto subida, y los archivos de GridFS se nombran a sí mismos: no son usos. */
const NO_ES_USO = /^(auditoria|system\..*|.*\.(files|chunks))$/;
const MENCION = /([a-f0-9]{24})(?:-480)?\.(?:webp|jpg)/g;

type Archivo = mongoose.mongo.GridFSFile;
interface Grupo {
  id: string;
  archivos: Archivo[];
  bytes: number;
  /** Última vez que se subió o se asignó. */
  tocadaEn: Date;
}

/** Ids de todas las fotos nombradas en cualquier documento de la base. */
async function fotosEnUso(): Promise<Set<string>> {
  const db = mongoose.connection.db;
  if (!db) throw new ErrorHttp(503, 'Base de datos no disponible');
  // Con el catálogo vacío (por ejemplo, un respaldo restaurado a medias) todas las fotos parecerían sin uso
  if (!(await db.collection('productos').findOne({}, { projection: { _id: 1 } }))) {
    throw new ErrorHttp(409, 'El catálogo está vacío: no se puede saber qué fotos están en uso.');
  }
  const usadas = new Set<string>();
  for (const { name } of await db.listCollections({}, { nameOnly: true }).toArray()) {
    if (NO_ES_USO.test(name)) continue;
    for await (const doc of db.collection(name).find()) {
      for (const m of JSON.stringify(doc).matchAll(MENCION)) usadas.add(m[1]);
    }
  }
  return usadas;
}

/** Fotos guardadas, con sus tamaños juntos. Un archivo con otro tipo de nombre no se considera nunca. */
async function fotosGuardadas(): Promise<Grupo[]> {
  const grupos = new Map<string, Grupo>();
  for await (const a of bucket().find()) {
    if (!PATRON_NOMBRE.test(a.filename)) continue;
    const id = a.filename.slice(0, 24);
    const g = grupos.get(id) ?? { id, archivos: [], bytes: 0, tocadaEn: new Date(0) };
    g.archivos.push(a);
    g.bytes += a.length;
    for (const f of [a.uploadDate, a.metadata?.usadaEn]) if (f instanceof Date && f > g.tocadaEn) g.tocadaEn = f;
    grupos.set(id, g);
  }
  return [...grupos.values()];
}

const limiteGracia = () => new Date(Date.now() - DIAS_GRACIA_FOTOS * 24 * 3600 * 1000);

function aFotoSinUso(g: Grupo): FotoSinUso {
  const chica = g.archivos.find((a) => a.filename.includes('-480.')) ?? g.archivos[0];
  const grande = g.archivos.find((a) => a !== chica) ?? chica;
  const por = grande.metadata?.subidaPor;
  return {
    id: g.id,
    grande: rutaFoto(grande.filename),
    chica: rutaFoto(chica.filename),
    bytes: g.bytes,
    subidaEn: grande.uploadDate.toISOString(),
    ...(typeof por === 'string' ? { subidaPor: por } : {}),
  };
}

export async function listarFotosSinUso(): Promise<FotosSinUso> {
  // Primero las guardadas: una foto que se suba mientras se busca su uso no alcanza a entrar en la lista
  const guardadas = await fotosGuardadas();
  const usadas = await fotosEnUso();
  const limite = limiteGracia();
  const libres = guardadas.filter((g) => !usadas.has(g.id));
  const sinUso = libres.filter((g) => g.tocadaEn < limite).map(aFotoSinUso).sort((a, b) => a.subidaEn.localeCompare(b.subidaEn));
  return {
    fotos: sinUso.slice(0, MAX_FOTOS_LIMPIEZA),
    total: sinUso.length,
    bytes: sinUso.reduce((n, f) => n + f.bytes, 0),
    enUso: guardadas.length - libres.length,
    recientes: libres.length - sinUso.length,
  };
}

/** Borra, de las fotos pedidas, solo las que siguen sin uso en este momento. */
export async function borrarFotosSinUso(ids: string[]): Promise<{ borradas: FotoSinUso[]; conservadas: string[]; fallas: unknown[] }> {
  const db = mongoose.connection.db;
  if (!db) throw new ErrorHttp(503, 'Base de datos no disponible');
  const pedidas = new Set(ids);
  const nombres = [...pedidas].flatMap((id) => ['.webp', '-480.webp', '.jpg', '-480.jpg'].map((fin) => id + fin));
  const archivos = db.collection('fotos.files');
  // Marcadas, reservarFotos las rechaza: nadie las puede asignar entre la revisión y el borrado
  await archivos.updateMany({ filename: { $in: nombres } }, { $set: { 'metadata.limpiandoEn': new Date() } });
  const borradas: FotoSinUso[] = [];
  const fallas: unknown[] = [];
  try {
    const usadas = await fotosEnUso();
    const limite = limiteGracia();
    for (const g of await fotosGuardadas()) {
      if (!pedidas.has(g.id) || usadas.has(g.id) || g.tocadaEn >= limite) continue;
      // Si una falla se sigue con las demás: así las que sí se borraron quedan en el registro
      try {
        for (const a of g.archivos) await bucket().delete(a._id);
        borradas.push(aFotoSinUso(g));
      } catch (e) {
        fallas.push(e);
      }
    }
  } finally {
    await archivos.updateMany({ filename: { $in: nombres } }, { $unset: { 'metadata.limpiandoEn': '' } });
  }
  const listas = new Set(borradas.map((f) => f.id));
  return { borradas, conservadas: [...pedidas].filter((id) => !listas.has(id)), fallas };
}
