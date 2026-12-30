import { existsSync } from 'node:fs';
import { beforeEach, describe, expect, it } from 'vitest';
import type { CatalogoPublico } from '@motos360/shared';
import mongoose from 'mongoose';
import { invalidarCatalogo } from '../src/modules/catalogo/cache-publica';
import { ProductoModel } from '../src/modules/catalogo/producto.model';
import { migrarDesdePhp, type ArchivoPhp, type CambiosPhp } from '../src/seed/migracion';
import { cargarCatalogoInicial, conEdicion, EDICIONES_DUENO, FAMILIAS_SEMILLA, MOTOS_SEMILLA, PRODUCTOS_DUENO, PRODUCTOS_SEMILLA, productosIniciales } from '../src/seed/seed';
import { cliente } from './ayuda';

const sinFoto = () => Promise.reject(new Error('no hay fotos'));
const leer = (slug: string) => ProductoModel.findOne({ slug }).lean();
/** El archivo del panel PHP tal como estaba al copiar las ediciones, con los cambios de `extra`. */
const php = (extra: Record<string, CambiosPhp> = {}): ArchivoPhp => {
  const conFecha = (l: Record<string, object>) => Object.fromEntries(Object.entries(l).map(([id, e]) => [id, { ...e, editado: '2026-12-23T20:00:00Z' }]));
  return { productos: { ...conFecha(EDICIONES_DUENO.productos), ...extra }, motos: conFecha(EDICIONES_DUENO.motos) };
};
const semilla = (id: string) => PRODUCTOS_SEMILLA.find((p) => p.id === id)!;
const editados = Object.entries(EDICIONES_DUENO.productos);
const [conPrecio, ePrecio] = editados.find(([id, e]) => e.precio && !e.oculto && e.precioOferta === undefined && e.precio !== semilla(id).precio && !semilla(id).precioOferta)!;
const [conNombre, eNombre] = editados.find(([, e]) => e.nombre && !e.oculto)!;
const [oculto] = editados.find(([, e]) => e.oculto)!;

describe('catálogo inicial con las ediciones del dueño', () => {
  beforeEach(async () => {
    await mongoose.connection.dropDatabase();
    invalidarCatalogo();
    await cargarCatalogoInicial({ edicionesDueno: true });
  });

  it('la copia solo trae datos públicos de productos y motos que existen', () => {
    const campos = new Set([...Object.values(EDICIONES_DUENO.productos), ...Object.values(EDICIONES_DUENO.motos)].flatMap((e) => Object.keys(e)));
    expect([...campos].filter((c) => !['nombre', 'precio', 'precioOferta', 'descripcion', 'oculto'].includes(c))).toEqual([]);
    expect(editados.filter(([id]) => !semilla(id))).toEqual([]);
    expect(Object.keys(EDICIONES_DUENO.motos).filter((id) => !MOTOS_SEMILLA.some((m) => m.id === id))).toEqual([]);
  });

  it('la tienda parte con sus precios y nombres, sin los ocultos', async () => {
    const c = (await cliente().get('/v1/catalogo').expect(200)).body as CatalogoPublico;
    const visibles = productosIniciales().filter((p) => !(EDICIONES_DUENO.productos[p.id]?.oculto ?? p.oculto));
    expect(c.productos.map((p) => p.id).sort()).toEqual(visibles.map((p) => p.id).sort());
    expect(c.motos).toHaveLength(MOTOS_SEMILLA.filter((m) => !EDICIONES_DUENO.motos[m.id]?.oculto).length);
    for (const p of c.productos) {
      const { stockDeMuestra, oculto: _, ...inicial } = visibles.find((x) => x.id === p.id)!;
      // Con stock de muestra, tenga o no SKU, "Consultar disponibilidad"
      expect(p).toEqual({ ...conEdicion(inicial, EDICIONES_DUENO.productos[p.id]), ...(stockDeMuestra ? { stock: 0, stockPorConfirmar: true } : {}) });
    }
    // Ninguna oferta de muestra quedó pegada a un precio del dueño
    expect(c.productos.filter((p) => p.precioOferta && p.precioOferta < p.precio / 2)).toEqual([]);
  });

  it('volver a cargar no pisa lo editado en el panel nuevo', async () => {
    await ProductoModel.updateOne({ slug: conPrecio }, { $set: { precio: 777 } });
    await cargarCatalogoInicial({ edicionesDueno: true });
    expect((await leer(conPrecio))!.precio).toBe(777);
  });

  it('el traspaso encima no cambia nada si el dueño no siguió editando', async () => {
    const r = await migrarDesdePhp(php(), sinFoto);
    expect(r).toMatchObject({ errores: [], saltados: [], noEncontrados: [], avisos: [] });
    expect(r.detalle.filter((d) => !d.endsWith(': sin cambios'))).toEqual([]);
  });

  it('trae lo que editó después y lo que volvió a como estaba', async () => {
    const r = await migrarDesdePhp(
      php({ [conPrecio]: { precio: 12345, editado: '2026-12-26T12:00:00Z' }, [conNombre]: { precio: 9990, editado: '2026-12-26T12:00:00Z' }, [oculto]: { precio: 5000, precioOferta: null, editado: '2026-12-26T12:00:00Z' } }),
      sinFoto,
      { escribir: true },
    );
    expect(r.errores).toEqual([]);
    expect(await leer(conPrecio)).toMatchObject({ precio: 12345 });
    expect(eNombre.nombre).not.toBe(semilla(conNombre).nombre);
    expect(await leer(conNombre)).toMatchObject({ precio: 9990, nombre: semilla(conNombre).nombre });
    expect(await leer(oculto)).toMatchObject({ precio: 5000, oculto: false });
  });

  it('con el Excel subido antes, --completar conserva su precio y trae el nombre nuevo', async () => {
    await ProductoModel.updateOne({ slug: conPrecio }, { $set: { precio: 4321, sku: '1', editadoEn: new Date('2026-12-27T12:00:00Z') } });
    await migrarDesdePhp(php({ [conPrecio]: { ...ePrecio, nombre: 'Nombre del 26', editado: '2026-12-26T12:00:00Z' } as CambiosPhp }), sinFoto, { escribir: true, completar: true });
    expect(await leer(conPrecio)).toMatchObject({ precio: 4321, nombre: 'Nombre del 26' });
  });

  it('avisa, sin deshacer, si un producto ya no está en el panel PHP', async () => {
    const datos = php();
    delete datos.productos![conPrecio];
    const r = await migrarDesdePhp(datos, sinFoto, { escribir: true });
    expect(r.avisos).toEqual([expect.stringContaining(`producto:${conPrecio}: ya no está en el panel PHP`)]);
    expect((await leer(conPrecio))!.precio).toBe(ePrecio.precio);
  });
});

describe('fotos y productos que mandó el dueño', () => {
  const porEditar = PRODUCTOS_DUENO.nuevos.find((p) => p.nombre === 'Por Editar')!;
  const nuevo = PRODUCTOS_DUENO.nuevos.find((p) => !p.oculto && p.sku)!;

  beforeEach(async () => {
    await mongoose.connection.dropDatabase();
    invalidarCatalogo();
    await ProductoModel.syncIndexes();
  });

  it('cada dato está completo, sin SKU ni direcciones repetidas', () => {
    const todos = productosIniciales();
    const skus = todos.flatMap((p) => p.sku?.toLowerCase() ?? []);
    expect(new Set(skus).size).toBe(skus.length);
    expect(new Set(todos.map((p) => p.id)).size).toBe(todos.length);
    expect(Object.keys(PRODUCTOS_DUENO.existentes).filter((id) => !semilla(id))).toEqual([]);
    for (const p of PRODUCTOS_DUENO.nuevos) {
      if (p.oculto) continue;
      // Sin SKU en su Excel no se conoce el stock: la tienda dice "Consultar disponibilidad"
      expect(!!p.sku || p.stockDeMuestra, p.id).toBe(true);
      expect(p.precio, p.id).toBeGreaterThan(0);
    }
  });

  it('cada foto existe en la tienda', () => {
    const fotos = [...Object.values(PRODUCTOS_DUENO.existentes), ...PRODUCTOS_DUENO.nuevos].flatMap((p) => [p.imagen!, p.imagenSm!, p.imagenLg!]);
    expect(fotos.filter((f) => !existsSync(new URL(`../../web/public${f}`, import.meta.url)))).toEqual([]);
  });

  it('cada producto cae en una subcategoría que existe', () => {
    const existe = new Set(FAMILIAS_SEMILLA.flatMap((f) => f.subcategorias.map((s) => `${f.id}/${s.slug}`)));
    expect(PRODUCTOS_DUENO.nuevos.filter((p) => !existe.has(`${p.categoria}/${p.subcategoria}`)).map((p) => p.id)).toEqual([]);
  });

  it('los guantes van en Guantes y protecciones, no en Otros accesorios', () => {
    expect(productosIniciales().filter((p) => /^guantes/i.test(p.nombre)).map((p) => p.subcategoria)).toEqual(['guantes-y-protecciones']);
  });

  it('los de precio confirmado aparte parten visibles y los sin SKU, por consultar', async () => {
    await cargarCatalogoInicial({ edicionesDueno: true });
    for (const [id, precio] of [['repuestos-ejes-de-levas-03', 59800], ['accesorios-rodilleras-07', 48600], ['accesorios-rodilleras-08', 74520]] as const) {
      expect(await leer(id), id).toMatchObject({ precio, oculto: false });
    }
    const r = await cliente().get('/v1/productos/repuestos-rectificadores-09').expect(200);
    expect(JSON.stringify(r.body)).toContain('"stockPorConfirmar":true');
  });

  it('los "Por Editar" parten ocultos y sin precio', async () => {
    await cargarCatalogoInicial({ edicionesDueno: true });
    expect(await leer(porEditar.id)).toMatchObject({ nombre: 'Por Editar', oculto: true, precio: 0 });
    await cliente().get(`/v1/productos/${porEditar.id}`).expect(404);
  });

  it('no repite un producto que el Excel ya creó con ese SKU', async () => {
    await cargarCatalogoInicial();
    await ProductoModel.updateOne({ slug: PRODUCTOS_SEMILLA[20].id }, { $set: { sku: nuevo.sku } });
    const r = await cargarCatalogoInicial({ edicionesDueno: true });
    expect(r.productos).toBe(PRODUCTOS_DUENO.nuevos.length - 1);
    expect(await leer(nuevo.id)).toBeNull();
  });

  it('el traspaso no publica un "Por Editar" salvo que el dueño lo haya mostrado', async () => {
    await cargarCatalogoInicial({ edicionesDueno: true });
    const editado = '2026-12-26T12:00:00Z';
    await migrarDesdePhp({ productos: { [porEditar.id]: { precio: 3000, editado } } }, sinFoto, { escribir: true });
    expect(await leer(porEditar.id)).toMatchObject({ precio: 3000, oculto: true });
    await migrarDesdePhp({ productos: { [porEditar.id]: { nombre: 'Filtro de aceite GN125', precio: 3000, oculto: false, editado: '2026-12-26T13:00:00Z' } } }, sinFoto, { escribir: true });
    expect(await leer(porEditar.id)).toMatchObject({ nombre: 'Filtro de aceite GN125', oculto: false });
  });
});
