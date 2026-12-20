/** Subcategorías de cada familia (Repuestos, Lubricantes, Accesorios), editables desde el panel. */
import type { Familia, FamiliaId } from '@motos360/shared';
import { ErrorHttp, noEncontrado } from '../../lib/errores';
import { invalidarCatalogo } from '../catalogo/cache-publica';
import { aFamilia, FamiliaModel } from '../catalogo/familia.model';
import { ProductoModel } from '../catalogo/producto.model';

export interface FamiliaAdmin extends Familia {
  /** Productos vigentes por subcategoría (para saber cuál se puede quitar). */
  conteo: Record<string, number>;
}

async function conteos(familia: FamiliaId) {
  const filas = await ProductoModel.aggregate<{ _id: string; n: number }>([
    { $match: { categoria: familia, eliminadoEn: null } },
    { $group: { _id: '$subcategoria', n: { $sum: 1 } } },
  ]);
  return Object.fromEntries(filas.map((f) => [f._id, f.n]));
}

export async function listarFamiliasAdmin(): Promise<FamiliaAdmin[]> {
  const docs = await FamiliaModel.find().sort({ orden: 1 }).lean();
  return Promise.all(docs.map(async (d) => ({ ...aFamilia(d), conteo: await conteos(d._id) })));
}

export async function actualizarFamilia(id: FamiliaId, datos: { nombre: string; subcategorias: { slug: string; nombre: string }[] }): Promise<FamiliaAdmin> {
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
  return { ...aFamilia(f.toObject()), conteo: n };
}
