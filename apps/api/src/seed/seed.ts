/**
 * Carga el catálogo inicial (productos, motos y familias que venían en el repo de la tienda).
 *
 * Se puede correr las veces que haga falta: actualiza lo que viene en los JSON sin tocar
 * lo que el dueño editó desde el panel (sus cambios de nombre, precio, foto, etc. se conservan)
 * y nunca borra productos.
 */
import type { Familia, Moto, Producto } from '@motos360/shared';
import familiasJson from './datos/familias.json';
import motosJson from './datos/motos.json';
import productosJson from './datos/productos.json';
import { FamiliaModel } from '../modules/catalogo/familia.model';
import { MotoModel } from '../modules/catalogo/moto.model';
import { ProductoModel } from '../modules/catalogo/producto.model';

export const PRODUCTOS_SEMILLA = productosJson as Producto[];
export const MOTOS_SEMILLA = motosJson as Moto[];
export const FAMILIAS_SEMILLA = familiasJson as Omit<Familia, 'href'>[];

const originalProducto = (p: Producto) => ({
  nombre: p.nombre,
  precio: p.precio,
  ...(p.precioOferta != null ? { precioOferta: p.precioOferta } : {}),
  descripcion: p.descripcion ?? '',
  imagen: p.imagen,
  imagenSm: p.imagenSm,
  imagenLg: p.imagenLg,
});

const originalMoto = (m: Moto) => ({
  nombre: m.nombre,
  precio: m.precio,
  descripcion: m.descripcion,
  imagenPrincipal: m.imagenPrincipal,
  imagenSm: m.imagenSm,
  imagenLg: m.imagenLg,
  imagenes: m.imagenes,
});

export async function cargarCatalogoInicial({ soloSiVacio = false } = {}) {
  if (soloSiVacio && (await ProductoModel.estimatedDocumentCount()) > 0) {
    return { cargado: false, productos: 0, motos: 0, familias: 0 };
  }

  await FamiliaModel.bulkWrite(
    FAMILIAS_SEMILLA.map((f, orden) => ({
      updateOne: { filter: { _id: f.id }, update: { $set: { nombre: f.nombre, orden, subcategorias: f.subcategorias } }, upsert: true },
    })),
  );

  const editadosP = new Set((await ProductoModel.find({ editadoEn: { $ne: null } }).select('slug').lean()).map((d) => d.slug));
  await ProductoModel.bulkWrite(
    PRODUCTOS_SEMILLA.map((p, orden) => {
      const { id, nombre, precio, precioOferta, descripcion, imagen, imagenSm, imagenLg, ...fijos } = p;
      const editables = { nombre, precio, descripcion: descripcion ?? '', imagen, imagenSm, imagenLg };
      const sinEditar = !editadosP.has(id);
      return {
        updateOne: {
          filter: { slug: id },
          update: {
            $set: { ...fijos, orden, original: originalProducto(p), ...(sinEditar ? editables : {}), ...(sinEditar && precioOferta != null ? { precioOferta } : {}) },
            ...(sinEditar && precioOferta == null ? { $unset: { precioOferta: 1 } } : {}),
            $setOnInsert: { slug: id, oculto: false, editadoEn: null, ...(sinEditar ? {} : editables) },
          },
          upsert: true,
        },
      };
    }),
  );

  const editadosM = new Set((await MotoModel.find({ editadoEn: { $ne: null } }).select('slug').lean()).map((d) => d.slug));
  await MotoModel.bulkWrite(
    MOTOS_SEMILLA.map((m, orden) => {
      const { id, nombre, precio, descripcion, imagenPrincipal, imagenSm, imagenLg, imagenes, ...fijos } = m;
      const editables = { nombre, precio, descripcion, imagenPrincipal, imagenSm, imagenLg, imagenes };
      const sinEditar = !editadosM.has(id);
      return {
        updateOne: {
          filter: { slug: id },
          update: {
            $set: { ...fijos, orden, original: originalMoto(m), ...(sinEditar ? editables : {}) },
            $setOnInsert: { slug: id, oculto: false, editadoEn: null, ...(sinEditar ? {} : editables) },
          },
          upsert: true,
        },
      };
    }),
  );

  await Promise.all([ProductoModel.syncIndexes(), MotoModel.syncIndexes()]);
  return { cargado: true, productos: PRODUCTOS_SEMILLA.length, motos: MOTOS_SEMILLA.length, familias: FAMILIAS_SEMILLA.length };
}
