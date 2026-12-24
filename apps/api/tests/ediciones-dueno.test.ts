import { beforeEach, describe, expect, it } from 'vitest';
import type { CatalogoPublico } from '@motos360/shared';
import mongoose from 'mongoose';
import { invalidarCatalogo } from '../src/modules/catalogo/cache-publica';
import { ProductoModel } from '../src/modules/catalogo/producto.model';
import { migrarDesdePhp, type ArchivoPhp, type CambiosPhp } from '../src/seed/migracion';
import { cargarCatalogoInicial, conEdicion, EDICIONES_DUENO, MOTOS_SEMILLA, PRODUCTOS_SEMILLA } from '../src/seed/seed';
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
    expect(c.productos).toHaveLength(PRODUCTOS_SEMILLA.filter((p) => !EDICIONES_DUENO.productos[p.id]?.oculto).length);
    expect(c.motos).toHaveLength(MOTOS_SEMILLA.filter((m) => !EDICIONES_DUENO.motos[m.id]?.oculto).length);
    for (const p of c.productos) expect(p).toEqual({ ...conEdicion(semilla(p.id), EDICIONES_DUENO.productos[p.id]), stock: 0, stockPorConfirmar: true });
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
