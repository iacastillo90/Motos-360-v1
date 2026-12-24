import { beforeAll, describe, expect, it } from 'vitest';
import type { CatalogoPublico, FichaMoto, FichaProducto, ItemAdmin } from '@motos360/shared';
import { CambioModel } from '../src/modules/auditoria/cambio.model';
import { cargarCatalogoInicial, MOTOS_SEMILLA, PRODUCTOS_SEMILLA } from '../src/seed/seed';
import { ProductoModel } from '../src/modules/catalogo/producto.model';
import { admin, cliente } from './ayuda';

const publico = async () => (await cliente().get('/v1/catalogo').expect(200)).body as CatalogoPublico;

describe('catálogo completo desde el panel', () => {
  beforeAll(async () => {
    await cargarCatalogoInicial();
  });

  it('crea un producto: arma la dirección con el nombre y lo muestra en la tienda', async () => {
    const c = await admin();
    const r = await c.post('/v1/admin/productos').send({
      nombre: 'Kit de arrastre DID 428 reforzado', categoria: 'repuestos', subcategoria: 'frenos', marca: 'DID',
      precio: 39990, precioOferta: 34990, stock: 12, sku: 'DID-428', descripcion: 'Cadena, piñón y corona.',
      compatibilidad: [{ marca: 'Honda', modelo: 'CB190R', anioDesde: 2022, anioHasta: 2025 }],
      specs: [{ nombre: 'Paso', valor: '428' }],
    }).expect(201);
    const item = r.body as ItemAdmin;
    expect(item).toMatchObject({ id: 'kit-de-arrastre-did-428-reforzado', tipo: 'producto', precio: 39990, precioOferta: 34990, editado: false });
    expect((item.ficha as FichaProducto)).toMatchObject({ stock: 12, sku: 'DID-428', marca: 'DID' });
    const p = (await publico()).productos.find((x) => x.id === item.id)!;
    expect(p).toMatchObject({ nombre: 'Kit de arrastre DID 428 reforzado', imagen: '/img/placeholder.webp', stock: 12, demo: false });
    expect(p.compatibilidad).toEqual([{ marca: 'Honda', modelo: 'CB190R', anioDesde: 2022, anioHasta: 2025 }]);
    expect(p.specs).toEqual([{ nombre: 'Paso', valor: '428' }]);
    // El mismo nombre otra vez: dirección distinta
    const otro = await c.post('/v1/admin/productos').send({ nombre: 'Kit de arrastre DID 428 reforzado', categoria: 'repuestos', subcategoria: 'frenos', precio: 1 }).expect(201);
    expect(otro.body.id).toBe('kit-de-arrastre-did-428-reforzado-2');
  });

  it('valida el producto nuevo', async () => {
    const c = await admin();
    const sinSub = await c.post('/v1/admin/productos').send({ nombre: 'Algo nuevo', categoria: 'repuestos', subcategoria: 'no-existe', precio: 100 }).expect(400);
    expect(sinSub.body.campos.subcategoria).toMatch(/subcategoría/);
    const oferta = await c.post('/v1/admin/productos').send({ nombre: 'Algo nuevo', categoria: 'repuestos', subcategoria: 'frenos', precio: 100, precioOferta: 200 }).expect(400);
    expect(oferta.body.campos.precioOferta).toMatch(/menor/);
    const anios = await c.post('/v1/admin/productos').send({ nombre: 'Algo nuevo', categoria: 'repuestos', subcategoria: 'frenos', precio: 100, compatibilidad: [{ marca: 'Honda', modelo: 'X', anioDesde: 2025, anioHasta: 2020 }] }).expect(400);
    expect(Object.values(anios.body.campos)[0]).toMatch(/desde/);
    await cliente().post('/v1/admin/productos').send({ nombre: 'Algo nuevo', categoria: 'repuestos', subcategoria: 'frenos', precio: 100 }).expect(401);
  });

  it('edita la ficha: stock, marca, familia, compatibilidad y especificaciones', async () => {
    const c = await admin();
    const p0 = PRODUCTOS_SEMILLA[0];
    const r = await c.patch(`/v1/admin/items/producto/${p0.id}/ficha`).send({ stock: 0, marca: 'Brembo', categoria: 'repuestos', subcategoria: 'bujias', compatibilidad: [{ marca: 'Yamaha', modelo: 'FZ 150' }] }).expect(200);
    expect(r.body.ficha).toMatchObject({ stock: 0, marca: 'Brembo', subcategoria: 'bujias' });
    const p = (await publico()).productos.find((x) => x.id === p0.id)!;
    expect(p).toMatchObject({ stock: 0, marca: 'Brembo', subcategoria: 'bujias', compatibilidad: [{ marca: 'Yamaha', modelo: 'FZ 150' }] });
    // Restaurar original no toca la ficha (solo nombre, precio, oferta, descripción, foto y visibilidad)
    await c.post(`/v1/admin/items/producto/${p0.id}/restaurar`).expect(200);
    expect((await publico()).productos.find((x) => x.id === p0.id)!.stock).toBe(0);
    await c.patch(`/v1/admin/items/producto/${p0.id}/ficha`).send({ categoria: 'lubricantes', subcategoria: 'bujias' }).expect(400);
    await c.patch(`/v1/admin/items/producto/${p0.id}/ficha`).send({ stock: -1 }).expect(400);
    await c.patch(`/v1/admin/items/producto/${p0.id}/ficha`).send({ precio: 5 }).expect(400);
  });

  it('un SKU no se repite: ni al crear, ni en la ficha, ni con dos guardados a la vez', async () => {
    const c = await admin();
    const [a, b] = [PRODUCTOS_SEMILLA[5].id, PRODUCTOS_SEMILLA[6].id];
    const ficha = (id: string, sku: string) => c.patch(`/v1/admin/items/producto/${id}/ficha`).send({ sku });
    await ficha(a, ' Rep-1 ').expect(200);
    const r = await ficha(b, 'REP-1').expect(409);
    expect(r.body.campos.sku).toBe(`Ya lo tiene "${PRODUCTOS_SEMILLA[5].nombre}"`);
    const nuevo = { nombre: 'Producto con SKU usado', categoria: 'repuestos', subcategoria: 'frenos', precio: 100, sku: 'rep-1' };
    expect((await c.post('/v1/admin/productos').send(nuevo).expect(409)).body.campos.sku).toMatch(/Ya lo tiene/);
    // El mismo producto puede guardar su SKU otra vez o cambiarle las mayúsculas
    await ficha(a, 'REP-1').expect(200);
    // Dos personas al mismo tiempo: la base deja pasar solo a una
    const juntos = await Promise.all([ficha(a, 'REP-2'), ficha(b, 'rep-2')]);
    expect(juntos.map((x) => x.status).sort()).toEqual([200, 409]);
    await expect(ProductoModel.updateMany({ slug: { $in: [a, b] } }, { $set: { sku: 'REP-3' } })).rejects.toMatchObject({ code: 11000 });
    // Varios sin SKU no chocan, y el de un producto borrado queda libre
    await ficha(a, '').expect(200);
    await ficha(b, '').expect(200);
    const id = (await c.post('/v1/admin/productos').send({ ...nuevo, sku: 'REP-4' }).expect(201)).body.id;
    await c.delete(`/v1/admin/items/producto/${id}`).expect(200);
    await ficha(a, 'REP-4').expect(200);
    await ficha(a, '').expect(200);
  });

  it('con SKU repetidos de antes, la carga inicial no se cae y lo informa', async () => {
    const [a, b] = [PRODUCTOS_SEMILLA[5].id, PRODUCTOS_SEMILLA[6].id];
    await ProductoModel.collection.dropIndex('sku_unico');
    await ProductoModel.updateMany({ slug: { $in: [a, b] } }, { $set: { sku: 'DOBLE' } });
    expect((await cargarCatalogoInicial()).skuRepetidos).toBe(true);
    await ProductoModel.updateMany({ slug: { $in: [a, b] } }, { $unset: { sku: 1 } });
    expect((await cargarCatalogoInicial()).skuRepetidos).toBe(false);
  });

  it('crea y edita una moto con su ficha técnica y galería', async () => {
    const c = await admin();
    const r = await c.post('/v1/admin/motos').send({ nombre: 'Motorrad TT 300 Rally', tipo: 'enduro', marca: 'Motorrad', modelo: 'TT 300', anio: 2026, cilindrada: 292, precio: 3490000, potencia: '27 HP' }).expect(201);
    expect(r.body).toMatchObject({ id: 'motorrad-tt-300-rally', tipo: 'moto', grupo: 'Motos' });
    const galeria = ['/img/motos/moto-02-1200.webp', '/img/motos/moto-03-1200.webp'];
    const f = await c.patch('/v1/admin/items/moto/motorrad-tt-300-rally/ficha').send({ cilindrada: 300, freno: 'Doble disco', galeria }).expect(200);
    expect(f.body.ficha as FichaMoto).toMatchObject({ cilindrada: 300, freno: 'Doble disco', galeria, tipo: 'enduro' });
    const m = (await publico()).motos.find((x) => x.id === 'motorrad-tt-300-rally')!;
    expect(m).toMatchObject({ cilindrada: 300, freno: 'Doble disco', precio: 3490000, tipo: 'enduro' });
    expect(m.imagenes).toEqual(['/img/placeholder.webp', ...galeria]);
    await c.patch('/v1/admin/items/moto/motorrad-tt-300-rally/ficha').send({ galeria: ['https://malo.example/x.jpg'] }).expect(400);
    // La galería se mantiene al cambiar la foto principal y al restaurar
    await c.post('/v1/admin/items/moto/motorrad-tt-300-rally/restaurar').expect(200);
    expect((await publico()).motos.find((x) => x.id === 'motorrad-tt-300-rally')!.imagenes).toEqual(['/img/placeholder.webp', ...galeria]);
  });

  it('borra un producto: sale de la tienda y del panel, y la carga inicial no lo vuelve a crear', async () => {
    const c = await admin();
    const p1 = PRODUCTOS_SEMILLA[1];
    await c.delete(`/v1/admin/items/producto/${p1.id}`).expect(200);
    expect((await publico()).productos.find((x) => x.id === p1.id)).toBeUndefined();
    const items = (await c.get('/v1/admin/items').expect(200)).body as ItemAdmin[];
    expect(items.find((x) => x.id === p1.id)).toBeUndefined();
    await c.put(`/v1/admin/items/producto/${p1.id}`).send({ precio: 1 }).expect(404);
    await c.delete(`/v1/admin/items/producto/${p1.id}`).expect(404);
    await cargarCatalogoInicial();
    expect((await publico()).productos.find((x) => x.id === p1.id)).toBeUndefined();
    expect(await ProductoModel.countDocuments({ slug: p1.id })).toBe(1);
    await c.delete(`/v1/admin/items/moto/${MOTOS_SEMILLA[9].id}`).expect(200);
    expect((await publico()).motos).toHaveLength(MOTOS_SEMILLA.length);
  });

  it('subcategorías: renombra, agrega y ordena; no quita una que tiene productos', async () => {
    const c = await admin();
    const fams = (await c.get('/v1/admin/familias').expect(200)).body;
    const acc = fams.find((f: { id: string }) => f.id === 'accesorios');
    expect(acc.conteo.cascos).toBeGreaterThan(0);
    const nueva = [{ slug: 'guantes', nombre: 'Guantes' }, ...acc.subcategorias.map((s: { slug: string; nombre: string }) => (s.slug === 'cascos' ? { ...s, nombre: 'Cascos certificados' } : s))];
    const r = await c.put('/v1/admin/familias/accesorios').send({ nombre: 'Accesorios', subcategorias: nueva }).expect(200);
    expect(r.body.subcategorias[0]).toEqual({ slug: 'guantes', nombre: 'Guantes' });
    const pub = (await publico()).familias.find((f) => f.id === 'accesorios')!;
    expect(pub.subcategorias.map((s) => s.nombre)).toContain('Cascos certificados');
    const sinCascos = nueva.filter((s: { slug: string }) => s.slug !== 'cascos');
    const no = await c.put('/v1/admin/familias/accesorios').send({ nombre: 'Accesorios', subcategorias: sinCascos }).expect(409);
    expect(no.body.error).toMatch(/Cascos certificados \(\d+\)/);
    // Una vacía sí se puede quitar
    await c.put('/v1/admin/familias/accesorios').send({ nombre: 'Accesorios', subcategorias: nueva.slice(1) }).expect(200);
    await c.put('/v1/admin/familias/accesorios').send({ nombre: 'Accesorios', subcategorias: [] }).expect(400);
    await c.put('/v1/admin/familias/motos').send({ nombre: 'X', subcategorias: [{ slug: 'a', nombre: 'A' }] }).expect(404);
  });

  it('familias (4.6): crea una, vende en ella y solo la borra cuando queda sin productos', async () => {
    const c = await admin();
    const subcategorias = [{ slug: 'chaquetas', nombre: 'Chaquetas' }];
    const enTienda = async () => (await publico()).familias.map((f) => f.id);
    await publico(); // deja la caché cargada: crear y borrar la tienen que invalidar
    const r = await c.post('/v1/admin/familias').send({ nombre: 'Ropa y Protección', subcategorias }).expect(201);
    expect(r.body).toMatchObject({ id: 'ropa-y-proteccion', href: '/ropa-y-proteccion', base: false, conteo: {}, subcategorias });
    expect(await enTienda()).toEqual(['repuestos', 'lubricantes', 'accesorios', 'ropa-y-proteccion']);
    expect(await CambioModel.exists({ accion: 'familia.creada', entidadId: 'ropa-y-proteccion' })).not.toBeNull();

    const p = await c.post('/v1/admin/productos').send({ nombre: 'Chaqueta de prueba', categoria: 'ropa-y-proteccion', subcategoria: 'chaquetas', precio: 49_990, stock: 1 }).expect(201);
    expect(p.body.grupo).toBe('Ropa y Protección');
    const lista = await c.get('/v1/productos?familia=ropa-y-proteccion').expect(200);
    expect(lista.body.map((x: { id: string }) => x.id)).toEqual([p.body.id]);
    const no = await c.delete('/v1/admin/familias/ropa-y-proteccion').expect(409);
    expect(no.body.error).toMatch(/tiene 1 producto\./);
    expect(await enTienda()).toContain('ropa-y-proteccion');

    await c.delete(`/v1/admin/items/producto/${p.body.id}`).expect(200);
    await c.delete('/v1/admin/familias/ropa-y-proteccion').expect(200);
    expect(await enTienda()).toEqual(['repuestos', 'lubricantes', 'accesorios']);
    expect(await CambioModel.exists({ accion: 'familia.borrada', entidadId: 'ropa-y-proteccion' })).not.toBeNull();
    await c.delete('/v1/admin/familias/ropa-y-proteccion').expect(404);
    await c.post('/v1/admin/productos').send({ nombre: 'Otra chaqueta', categoria: 'ropa-y-proteccion', subcategoria: 'chaquetas', precio: 1 }).expect(400);
  });

  it('familias (4.6): no repite dirección, no ocupa las de la tienda y no borra las de origen', async () => {
    const c = await admin();
    const subcategorias = [{ slug: 'a', nombre: 'A' }];
    await c.post('/v1/admin/familias').send({ nombre: 'repuestos', subcategorias }).expect(409);
    for (const nombre of ['Motos', 'Carro', 'Contacto', 'Términos', '???']) await c.post('/v1/admin/familias').send({ nombre, subcategorias }).expect(409);
    await c.post('/v1/admin/familias').send({ nombre: 'Sin subcategorías', subcategorias: [] }).expect(400);
    const de = await c.delete('/v1/admin/familias/lubricantes').expect(409);
    expect(de.body.error).toMatch(/no se puede borrar/);
    const dos = await Promise.all([1, 2].map(() => c.post('/v1/admin/familias').send({ nombre: 'Al mismo tiempo', subcategorias })));
    expect(dos.map((x) => x.status).sort()).toEqual([201, 409]);
    await c.delete('/v1/admin/familias/al-mismo-tiempo').expect(200);
  });
});
