/** Familias del catálogo y sus subcategorías, editables desde el panel. */
import { FAMILIAS_BASE, FAMILIA_SIN_ASIGNAR, RUTAS_RESERVADAS, slugDe, type DatosFamilia, type Familia, type FamiliaId } from '@motos360/shared';
import { ErrorHttp, noEncontrado } from '../../lib/errores';
import { invalidarCatalogo } from '../catalogo/cache-publica';
import { aFamilia, FamiliaModel } from '../catalogo/familia.model';
import { ProductoModel } from '../catalogo/producto.model';

export interface FamiliaAdmin extends Familia {
  /** Productos vigentes por subcategoría (para saber cuál se puede quitar). */
  conteo: Record<string, number>;
  /** Familia de origen: la tienda enlaza a ella, no se borra. */
  base: boolean;
}

const aAdmin = (f: Familia, conteo: Record<string, number>): FamiliaAdmin => ({ ...f, conteo, base: FAMILIAS_BASE.includes(f.id) });

async function conteos(familia: FamiliaId) {
  const filas = await ProductoModel.aggregate<{ _id: string; n: number }>([
    { $match: { categoria: familia, eliminadoEn: null } },
    { $group: { _id: '$subcategoria', n: { $sum: 1 } } },
  ]);
  return Object.fromEntries(filas.map((f) => [f._id, f.n]));
}

export async function listarFamiliasAdmin(): Promise<FamiliaAdmin[]> {
  const docs = await FamiliaModel.find().sort({ orden: 1 }).lean();
  return Promise.all(docs.map(async (d) => aAdmin(aFamilia(d), await conteos(d._id))));
}

export async function actualizarFamilia(id: FamiliaId, datos: DatosFamilia): Promise<FamiliaAdmin> {
  const f = await FamiliaModel.findById(id);
  if (!f) throw noEncontrado('Familia');
  const n = await conteos(id);
  const quedan = new Set(datos.subcategorias.map((s) => s.slug));
  const conProductos = (f.subcategorias ?? []).filter((s) => !quedan.has(s.slug) && (n[s.slug] ?? 0) > 0);
  if (conProductos.length) {
    const lista = conProductos.map((s) => `${s.nombre} (${n[s.slug]})`).join(', ');
    throw new ErrorHttp(409, `No se puede quitar una subcategoría con productos: ${lista}. Muévelos o bórralos primero.`);
  }
  f.nombre = datos.nombre;
  f.set('subcategorias', datos.subcategorias);
  await f.save();
  invalidarCatalogo();
  return aAdmin(aFamilia(f.toObject()), n);
}

/** Familia nueva, al final de la lista. Su dirección sale del nombre y después no cambia. */
export async function crearFamilia(datos: DatosFamilia): Promise<FamiliaAdmin> {
  const id = slugDe(datos.nombre).slice(0, 60).replace(/-+$/, '');
  if (RUTAS_RESERVADAS.includes(id) || id === FAMILIA_SIN_ASIGNAR) throw new ErrorHttp(409, `La tienda ya usa la dirección /${id}. Elige otro nombre.`, { nombre: 'Elige otro nombre' });
  const repetida = () => new ErrorHttp(409, `Ya existe una familia con la dirección /${id}. Elige otro nombre.`, { nombre: 'Elige otro nombre' });
  if (await FamiliaModel.exists({ _id: id })) throw repetida();
  const ultima = await FamiliaModel.findOne().sort({ orden: -1 }).select('orden').lean();
  try {
    const f = await FamiliaModel.create({ _id: id, ...datos, orden: (ultima?.orden ?? -1) + 1 });
    invalidarCatalogo();
    return aAdmin(aFamilia(f.toObject()), {});
  } catch (e) {
    // Dos personas creando la misma a la vez: el _id único deja pasar solo una
    if ((e as { code?: number }).code === 11000) throw repetida();
    throw e;
  }
}

/** Borra una familia sin productos vigentes (los ocultos cuentan: siguen en el panel). */
export async function borrarFamilia(id: FamiliaId) {
  const f = await FamiliaModel.findById(id).lean();
  if (!f) throw noEncontrado('Familia');
  if (FAMILIAS_BASE.includes(id)) throw new ErrorHttp(409, `${f.nombre} no se puede borrar: el inicio y el pie de la tienda enlazan a ella.`);
  const n = await ProductoModel.countDocuments({ categoria: id, eliminadoEn: null });
  if (n) throw new ErrorHttp(409, `No se puede borrar ${f.nombre}: tiene ${n} ${n === 1 ? 'producto' : 'productos'}. Muévelos o bórralos primero.`);
  await FamiliaModel.deleteOne({ _id: id });
  invalidarCatalogo();
}
