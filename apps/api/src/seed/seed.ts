/**
 * Carga el catálogo inicial (productos, motos y familias que venían en el repo de la tienda).
 *
 * Se puede correr las veces que haga falta: actualiza lo que viene en los JSON sin tocar
 * lo que el dueño editó desde el panel (sus cambios de nombre, precio, foto, etc. se conservan)
 * y nunca borra productos.
 */
import type { EdicionItem, Familia, Moto, Producto, Sitio } from '@motos360/shared';
import edicionesJson from './datos/ediciones-dueno.json';
import familiasJson from './datos/familias.json';
import motosJson from './datos/motos.json';
import productosJson from './datos/productos.json';
import sitioJson from './datos/sitio.json';
import { SitioModel } from '../modules/sitio/sitio.model';
import { FamiliaModel } from '../modules/catalogo/familia.model';
import { MotoModel } from '../modules/catalogo/moto.model';
import { ProductoModel } from '../modules/catalogo/producto.model';
import { invalidarCatalogo } from '../modules/catalogo/cache-publica';

export const PRODUCTOS_SEMILLA = productosJson as Producto[];
export const MOTOS_SEMILLA = motosJson as Moto[];
export const FAMILIAS_SEMILLA = familiasJson as Omit<Familia, 'href'>[];
export const SITIO_SEMILLA = sitioJson as Sitio;

/** Lo que el dueño editó en el panel PHP del sitio publicado (copia del 24-dic-2026), por id. */
export const EDICIONES_DUENO = edicionesJson as { productos: Record<string, EdicionItem>; motos: Record<string, EdicionItem> };

/** Aplica una edición del dueño sobre el dato de partida. `oculto` se guarda aparte: no es parte de la ficha. */
export function conEdicion<T extends Producto | Moto>(item: T, e: EdicionItem | undefined): T {
  if (!e) return item;
  const r = { ...item, nombre: e.nombre ?? item.nombre, precio: e.precio ?? item.precio, descripcion: e.descripcion ?? item.descripcion };
  if ('categoria' in r) {
    const oferta = e.precioOferta === undefined ? r.precioOferta : e.precioOferta;
    // Igual que en el panel: una oferta que no baja el precio no es oferta
    if (oferta != null && oferta < r.precio) r.precioOferta = oferta;
    else delete r.precioOferta;
  }
  return r;
}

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

/**
 * Solo agrega lo que falta: nunca cambia ni borra lo que ya está en la base, porque desde el panel
 * se edita todo (precios, stock, fichas, subcategorías). Un producto borrado en el panel tampoco
 * vuelve, porque se guarda marcado como borrado.
 *
 * `edicionesDueno`: una base nueva parte con los precios, nombres y ocultos que el dueño puso en el sitio publicado.
 * Su stock sigue siendo inventado, así que queda marcado como de muestra y la tienda no lo publica.
 * Lo usan `npm run seed` y SEED_ON_START; las pruebas trabajan con el catálogo de muestra.
 */
export async function cargarCatalogoInicial({ edicionesDueno = false }: { edicionesDueno?: boolean } = {}) {
  const ediciones = edicionesDueno ? EDICIONES_DUENO : { productos: {}, motos: {} };
  const rf = await FamiliaModel.bulkWrite(
    FAMILIAS_SEMILLA.map((f, orden) => ({
      updateOne: { filter: { _id: f.id }, update: { $setOnInsert: { nombre: f.nombre, orden, subcategorias: f.subcategorias } }, upsert: true },
    })),
  );

  const rp = await ProductoModel.bulkWrite(
    PRODUCTOS_SEMILLA.map((semilla, orden) => {
      const e = ediciones.productos[semilla.id];
      const p = conEdicion(semilla, e);
      const { id, ...resto } = p;
      return {
        updateOne: {
          filter: { slug: id },
          update: { $setOnInsert: { ...resto, slug: id, orden, stockDeMuestra: edicionesDueno, oculto: !!e?.oculto, editadoEn: null, eliminadoEn: null, creadoEnPanel: false, original: originalProducto(p) } },
          upsert: true,
        },
      };
    }),
  );

  const rm = await MotoModel.bulkWrite(
    MOTOS_SEMILLA.map((semilla, orden) => {
      const e = ediciones.motos[semilla.id];
      const m = conEdicion(semilla, e);
      const { id, ...resto } = m;
      return {
        updateOne: {
          filter: { slug: id },
          update: { $setOnInsert: { ...resto, slug: id, orden, oculto: !!e?.oculto, editadoEn: null, eliminadoEn: null, creadoEnPanel: false, original: originalMoto(m) } },
          upsert: true,
        },
      };
    }),
  );

  const rs = await SitioModel.updateOne({ _id: 'principal' }, { $setOnInsert: { contenido: SITIO_SEMILLA } }, { upsert: true });

  // Con SKU repetidos en la base no se puede armar el índice que los impide: la API parte igual y lo avisa
  let skuRepetidos = false;
  await Promise.all([
    ProductoModel.syncIndexes().catch((e: { code?: number }) => {
      if (e.code !== 11000) throw e;
      skuRepetidos = true;
    }),
    MotoModel.syncIndexes(),
  ]);
  invalidarCatalogo();
  const cargado = rp.upsertedCount + rm.upsertedCount + rf.upsertedCount + rs.upsertedCount > 0;
  return { cargado, productos: rp.upsertedCount, motos: rm.upsertedCount, familias: rf.upsertedCount, sitio: rs.upsertedCount, skuRepetidos };
}
