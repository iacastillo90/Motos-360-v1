import { beforeAll, describe, expect, it } from 'vitest';
import type { CatalogoPublico } from '@motos360/shared';
import { cargarCatalogoInicial, MOTOS_SEMILLA, PRODUCTOS_SEMILLA } from '../src/seed/seed';
import { ProductoModel } from '../src/modules/catalogo/producto.model';
import { cliente } from './ayuda';

describe('catálogo público', () => {
  beforeAll(async () => {
    await cargarCatalogoInicial();
  });

  it('GET /v1/catalogo entrega familias, productos y motos en el orden original', async () => {
    const r = await cliente().get('/v1/catalogo').expect(200);
    const c = r.body as CatalogoPublico;
    expect(c.familias.map((f) => f.id)).toEqual(['repuestos', 'lubricantes', 'accesorios']);
    expect(c.familias[0].href).toBe('/repuestos');
    expect(c.productos).toHaveLength(PRODUCTOS_SEMILLA.length);
    expect(c.motos).toHaveLength(MOTOS_SEMILLA.length);
    expect(c.productos[0]).toEqual(PRODUCTOS_SEMILLA[0]);
    expect(c.motos.map((m) => m.id)).toEqual(MOTOS_SEMILLA.map((m) => m.id));
    expect(c.actualizado).toMatch(/^\d{4}-/);
    expect(r.headers['cache-control']).toBe('no-cache');
    expect(r.headers.etag).toBeTruthy();
  });

  it('cada producto sale igual que en el catálogo original', async () => {
    const r = await cliente().get('/v1/productos').expect(200);
    expect(r.body).toEqual(PRODUCTOS_SEMILLA);
  });

  it('filtra por familia, subcategoría y ofertas', async () => {
    const lub = await cliente().get('/v1/productos?familia=lubricantes').expect(200);
    expect(lub.body.length).toBe(PRODUCTOS_SEMILLA.filter((p) => p.categoria === 'lubricantes').length);
    const frenos = await cliente().get('/v1/productos?familia=repuestos&subcategoria=frenos').expect(200);
    expect(frenos.body.every((p: { subcategoria: string }) => p.subcategoria === 'frenos')).toBe(true);
    const ofertas = await cliente().get('/v1/productos?oferta=1').expect(200);
    expect(ofertas.body.length).toBe(PRODUCTOS_SEMILLA.filter((p) => p.precioOferta).length);
    await cliente().get('/v1/productos?familia=motos').expect(400);
  });

  it('busca por texto', async () => {
    const r = await cliente().get('/v1/productos?q=pastillas').expect(200);
    expect(r.body.length).toBeGreaterThan(0);
    expect(r.body.every((p: { nombre: string; descripcion: string }) => /pastilla/i.test(p.nombre + p.descripcion))).toBe(true);
  });

  it('ficha de producto y de moto; 404 si no existe', async () => {
    const p = PRODUCTOS_SEMILLA[3];
    expect((await cliente().get(`/v1/productos/${p.id}`).expect(200)).body).toEqual(p);
    const m = MOTOS_SEMILLA[0];
    expect((await cliente().get(`/v1/motos/${m.id}`).expect(200)).body).toEqual(m);
    const no = await cliente().get('/v1/productos/no-existe').expect(404);
    expect(no.body.error).toMatch(/no encontrado/);
  });

  it('los ocultos no salen en la tienda', async () => {
    const p = PRODUCTOS_SEMILLA[0];
    await ProductoModel.updateOne({ slug: p.id }, { oculto: true });
    const c = (await cliente().get('/v1/catalogo').expect(200)).body as CatalogoPublico;
    expect(c.productos.find((x) => x.id === p.id)).toBeUndefined();
    await cliente().get(`/v1/productos/${p.id}`).expect(404);
    await ProductoModel.updateOne({ slug: p.id }, { oculto: false });
  });

  it('la carga inicial se puede repetir sin duplicar', async () => {
    await cargarCatalogoInicial();
    expect(await ProductoModel.countDocuments()).toBe(PRODUCTOS_SEMILLA.length);
  });

  it('salud, raíz y rutas desconocidas', async () => {
    const s = await cliente().get('/salud').expect(200);
    expect(s.body).toMatchObject({ ok: true, db: 'conectada' });
    await cliente().get('/').expect(200);
    const r = await cliente().get('/v1/nada').expect(404);
    expect(r.body.error).toBe('Ruta no encontrada');
  });

  it('CORS: responde a la tienda y no a otros sitios', async () => {
    const ok = await cliente().options('/v1/catalogo').set('Access-Control-Request-Method', 'GET').expect(204);
    expect(ok.headers['access-control-allow-origin']).toBe('http://localhost:8080');
    expect(ok.headers['access-control-allow-credentials']).toBe('true');
    const otro = await cliente().options('/v1/catalogo').set('Origin', 'https://malo.example').set('Access-Control-Request-Method', 'GET');
    expect(otro.headers['access-control-allow-origin']).toBeUndefined();
  });
});
