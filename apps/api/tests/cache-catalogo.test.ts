/**
 * Caché en memoria de GET /v1/catalogo y GET /v1/sitio (auditoría de rendimiento R15 / T4).
 * - El 304 y el 200 repetido salen de la memoria, sin consultas a MongoDB; ETag fuerte y br/gzip.
 * - Condición del dueño: cada vía que cambia productos, precios, stock o el sitio invalida la caché
 *   (panel, movimientos de inventario, pedidos creados, vencidos y anulados, sincronización 2.5 y
 *   editor del sitio). Antes de cada cambio se comprueba que la lectura estaba en caché (HIT).
 * - Crear un pedido nunca usa la caché: precio y stock salen de MongoDB aunque la caché esté vieja.
 * - TTL corto como red de seguridad, y una lectura en curso durante una invalidación no se guarda.
 */
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { brotliDecompressSync, gunzipSync } from 'node:zlib';
import express from 'express';
import mongoose from 'mongoose';
import supertest from 'supertest';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import type { CatalogoPublico, NuevoPedido, Producto, Sitio } from '@motos360/shared';
import { crearApp } from '../src/app';
import { leerEnv } from '../src/config/env';
import { crearLogger } from '../src/lib/logger';
import { esLecturaPublica } from '../src/middlewares/limites';
import { crearCachePublica, invalidarCatalogo, TTL_CACHE_MS } from '../src/modules/catalogo/cache-publica';
import { ProductoModel } from '../src/modules/catalogo/producto.model';
import { crearInventarioExterno } from '../src/modules/inventario-externo/inventario-externo';
import { crearProveedorFalso } from '../src/modules/inventario-externo/proveedor-falso';
import { PedidoModel } from '../src/modules/pedidos/pedido.model';
import { liberarVencidos } from '../src/modules/pedidos/pedidos.service';
import { SitioModel } from '../src/modules/sitio/sitio.model';
import { cargarCatalogoInicial } from '../src/seed/seed';
import { ORIGEN, conRol } from './ayuda';

const envBase = { NODE_ENV: 'test', PAGO_SIMULADO: 'true', MONGODB_URI: 'mongodb://x', JWT_SECRET: 'p'.repeat(40), CORS_ORIGINS: ORIGEN, TIENDA_URL: ORIGEN, API_PUBLIC_URL: 'http://localhost:4000' };
const proveedor = crearProveedorFalso();
// Una sola app para todo el archivo, con el proveedor falso del sistema del local (margen 0)
const app = crearApp({ env: leerEnv(envBase), log: crearLogger('silent', false), factorLimites: 100, inventarioExterno: crearInventarioExterno({ proveedor, minutos: 0, margen: 0 }), cachePublica: true });

type Agente = Awaited<ReturnType<typeof conRol>>;
let dueno: Agente;

const publico = () => supertest(app).get('/v1/catalogo').set('Origin', ORIGEN);

/** Lee el catálogo dos veces y exige que la segunda venga de la caché: así la prueba demuestra la invalidación. */
async function catalogoEnCache(): Promise<CatalogoPublico> {
  await publico().expect(200);
  const r = await publico().expect(200);
  expect(r.headers['x-cache']).toBe('HIT');
  return r.body as CatalogoPublico;
}

async function leerProducto(slug: string): Promise<{ p: Producto | undefined; cache: string }> {
  const r = await publico().expect(200);
  return { p: (r.body as CatalogoPublico).productos.find((x) => x.id === slug), cache: r.headers['x-cache'] };
}

const pedido = (items: NuevoPedido['items'], email = 'maria@correo.cl'): NuevoPedido => ({
  items,
  cliente: { nombre: 'María González', email, telefono: '+56 9 1234 5678', rut: '12.345.678-5' },
  despacho: { tipo: 'retiro' },
  aceptaTerminos: true,
});
const comprar = (items: NuevoPedido['items'], email?: string) =>
  supertest(app).post('/v1/pedidos').set('Origin', ORIGEN).set('X-Motos360', '1').send(pedido(items, email));

/** GET /v1/catalogo con node:http, que no descomprime: así se ven los bytes tal como salen. */
async function crudo(acepta: string): Promise<{ encoding?: string; cuerpo: Buffer }> {
  const servidor = app.listen(0);
  await new Promise((r) => servidor.once('listening', r));
  const { port } = servidor.address() as AddressInfo;
  try {
    return await new Promise((resolver, rechazar) => {
      http
        .get({ port, path: '/v1/catalogo', headers: { 'Accept-Encoding': acepta, Origin: ORIGEN } }, (res) => {
          const partes: Buffer[] = [];
          res.on('data', (c: Buffer) => partes.push(c));
          res.on('end', () => resolver({ encoding: res.headers['content-encoding'], cuerpo: Buffer.concat(partes) }));
        })
        .on('error', rechazar);
    });
  } finally {
    servidor.close();
  }
}

/** Cuenta las operaciones que la API manda a MongoDB mientras corre `fn`. */
async function contarConsultas(fn: () => Promise<unknown>) {
  let n = 0;
  mongoose.set('debug', () => {
    n++;
  });
  try {
    await fn();
  } finally {
    mongoose.set('debug', false);
  }
  return n;
}

beforeAll(async () => {
  await cargarCatalogoInicial();
  await SitioModel.updateOne({ _id: 'principal' }, { $set: { 'contenido.tienda.ventaEnLinea': true } });
  invalidarCatalogo(); // el cambio de arriba se hizo directo en la base
  dueno = await conRol('dueno', app);
});

afterEach(() => {
  vi.useRealTimers();
});

describe('respuestas desde la caché', () => {
  it('el 304 y el 200 repetido salen de la memoria, sin consultar MongoDB', async () => {
    invalidarCatalogo();
    const primera = await publico().expect(200);
    expect(primera.headers['x-cache']).toBe('MISS');
    expect(primera.headers['cache-control']).toBe('no-cache');
    expect(primera.headers.etag).toMatch(/^"[\w-]+"$/); // fuerte (sin W/)
    expect(primera.headers.vary).toMatch(/Accept-Encoding/i);

    const n304 = await contarConsultas(async () => {
      const r = await publico().set('If-None-Match', primera.headers.etag).expect(304);
      expect(r.headers.etag).toBe(primera.headers.etag);
    });
    expect(n304).toBe(0);
    const n200 = await contarConsultas(async () => {
      const r = await publico().expect(200);
      expect(r.headers['x-cache']).toBe('HIT');
      expect(r.body).toEqual(primera.body);
    });
    expect(n200).toBe(0);
    // Un ETag débil del mismo cuerpo (proxies que lo debilitan) también sirve para revalidar
    await publico().set('If-None-Match', `W/${primera.headers.etag}`).expect(304);
  });

  it('entrega br, gzip o sin comprimir según Accept-Encoding, con el mismo contenido', async () => {
    const plano = await publico().set('Accept-Encoding', 'identity').expect(200);
    expect(plano.headers['content-encoding']).toBeUndefined();
    expect(plano.headers['content-type']).toMatch(/application\/json/);
    const br = await crudo('gzip, br');
    expect(br.encoding).toBe('br');
    expect(JSON.parse(brotliDecompressSync(br.cuerpo).toString())).toEqual(plano.body);
    const gz = await crudo('gzip');
    expect(gz.encoding).toBe('gzip');
    expect(JSON.parse(gunzipSync(gz.cuerpo).toString())).toEqual(plano.body);
    // El cliente que rechaza brotli recibe gzip
    expect((await crudo('br;q=0, gzip')).encoding).toBe('gzip');
  });

  it('GET /v1/sitio también sale de la caché (304 sin consultas)', async () => {
    invalidarCatalogo();
    const a = await supertest(app).get('/v1/sitio').expect(200);
    expect(a.headers['x-cache']).toBe('MISS');
    expect(a.body.contenido.contacto).toBeTruthy();
    const n = await contarConsultas(() => supertest(app).get('/v1/sitio').set('If-None-Match', a.headers.etag).expect(304));
    expect(n).toBe(0);
  });

  it('el TTL es la red de seguridad: un cambio hecho por otra instancia se ve al vencer', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    const slug = 'motor-baterias-05';
    await catalogoEnCache();
    // Cambio directo en la base, como si lo hubiera hecho otra instancia de la API
    await ProductoModel.updateOne({ slug }, { $set: { precio: 77_770 } });
    expect((await leerProducto(slug)).p?.precio).not.toBe(77_770);
    vi.setSystemTime(Date.now() + TTL_CACHE_MS + 1);
    const despues = await leerProducto(slug);
    expect(despues.cache).toBe('MISS');
    expect(despues.p?.precio).toBe(77_770);
  });

  it('una lectura que estaba en curso al invalidar no guarda su resultado viejo', async () => {
    let version = 1;
    let soltar!: () => void;
    const mini = express();
    mini.get('/x', crearCachePublica().servir('prueba-carrera', async () => {
      const v = version;
      if (v === 1) await new Promise<void>((r) => (soltar = r));
      return { v };
    }));
    const lenta = supertest(mini).get('/x').then((r) => r);
    await vi.waitFor(() => expect(soltar).toBeTypeOf('function'));
    version = 2; // la escritura termina...
    invalidarCatalogo(); // ...y se invalida mientras la lectura vieja sigue en curso
    soltar();
    expect((await lenta).body).toEqual({ v: 1 });
    const siguiente = await supertest(mini).get('/x').expect(200);
    expect(siguiente.body).toEqual({ v: 2 });
    expect(siguiente.headers['x-cache']).toBe('MISS');
  });

  it('con NODE_ENV=test y sin pedirla, la caché está apagada (las pruebas de la tienda cambian MongoDB directo)', async () => {
    const sinCache = crearApp({ env: leerEnv(envBase), log: crearLogger('silent', false), factorLimites: 100 });
    const slug = 'motor-baterias-04';
    const leer = () => supertest(sinCache).get('/v1/catalogo').set('Origin', ORIGEN).expect(200);
    const a = await leer();
    expect(a.headers['x-cache']).toBe('BYPASS');
    await ProductoModel.updateOne({ slug }, { $set: { precio: 66_660 } });
    const b = await leer();
    expect(b.body.productos.find((p: Producto) => p.id === slug).precio).toBe(66_660);
    // Igual responde 304 con el ETag
    await supertest(sinCache).get('/v1/catalogo').set('Origin', ORIGEN).set('If-None-Match', b.headers.etag).expect(304);
    invalidarCatalogo();
  });

  it('las lecturas públicas tienen su propio tope y no gastan el general', () => {
    expect(esLecturaPublica({ method: 'GET', path: '/v1/catalogo' })).toBe(true);
    expect(esLecturaPublica({ method: 'GET', path: '/v1/sitio' })).toBe(true);
    expect(esLecturaPublica({ method: 'HEAD', path: '/v1/fotos/abc.webp' })).toBe(true);
    expect(esLecturaPublica({ method: 'POST', path: '/v1/pedidos' })).toBe(false);
    expect(esLecturaPublica({ method: 'GET', path: '/v1/admin/sitio' })).toBe(false);
    expect(esLecturaPublica({ method: 'GET', path: '/v1/pedidos/M360-1' })).toBe(false);
  });
});

describe('cada cambio invalida la caché (condición del dueño)', () => {
  it('panel: precio, oferta y ocultar un producto', async () => {
    const slug = 'repuestos-frenos-02';
    await catalogoEnCache();
    await dueno.put(`/v1/admin/items/producto/${slug}`).send({ precio: 45_670 }).expect(200);
    expect((await leerProducto(slug)).p?.precio).toBe(45_670);

    await catalogoEnCache();
    await dueno.put(`/v1/admin/items/producto/${slug}`).send({ precio: 45_670, oculto: true }).expect(200);
    expect((await leerProducto(slug)).p).toBeUndefined();

    await catalogoEnCache();
    await dueno.post(`/v1/admin/items/producto/${slug}/restaurar`).expect(200);
    expect((await leerProducto(slug)).p).toBeTruthy();
  });

  it('panel: stock en la ficha, producto nuevo, borrado, moto y familia', async () => {
    const slug = 'repuestos-frenos-03';
    await catalogoEnCache();
    await dueno.patch(`/v1/admin/items/producto/${slug}/ficha`).send({ stock: 17 }).expect(200);
    expect((await leerProducto(slug)).p?.stock).toBe(17);

    await catalogoEnCache();
    const nuevo = await dueno.post('/v1/admin/productos').send({ nombre: 'Filtro de aire caché', categoria: 'repuestos', subcategoria: 'frenos', precio: 9_990, stock: 3 }).expect(201);
    expect((await leerProducto(nuevo.body.id)).p).toMatchObject({ precio: 9_990, stock: 3 });

    await catalogoEnCache();
    await dueno.delete(`/v1/admin/items/producto/${nuevo.body.id}`).expect(200);
    expect((await leerProducto(nuevo.body.id)).p).toBeUndefined();

    const moto = (await catalogoEnCache()).motos[0];
    await dueno.put(`/v1/admin/items/moto/${moto.id}`).send({ precio: 3_210_000 }).expect(200);
    expect((await publico().expect(200)).body.motos[0]).toMatchObject({ id: moto.id, precio: 3_210_000 });

    const fam = (await catalogoEnCache()).familias.find((f) => f.id === 'accesorios')!;
    await dueno.put('/v1/admin/familias/accesorios').send({ nombre: 'Accesorios y equipamiento', subcategorias: fam.subcategorias }).expect(200);
    expect((await publico().expect(200)).body.familias.find((f: { id: string }) => f.id === 'accesorios').nombre).toBe('Accesorios y equipamiento');
  });

  it('movimiento de inventario del panel (entrada y merma)', async () => {
    const slug = 'motor-baterias-02';
    await ProductoModel.updateOne({ slug }, { $set: { stock: 10 } });
    invalidarCatalogo();
    await catalogoEnCache();
    await dueno.post(`/v1/admin/inventario/${slug}/movimientos`).send({ tipo: 'entrada', cantidad: 5, motivo: 'Factura 55' }).expect(201);
    expect((await leerProducto(slug)).p?.stock).toBe(15);
    await catalogoEnCache();
    await dueno.post(`/v1/admin/inventario/${slug}/movimientos`).send({ tipo: 'merma', cantidad: 4, motivo: 'Dañado' }).expect(201);
    expect((await leerProducto(slug)).p?.stock).toBe(11);
  });

  it('pedido creado, anulado en el panel y vencido', async () => {
    const slug = 'motor-baterias-03';
    await ProductoModel.updateOne({ slug }, { $set: { stock: 8 } });
    invalidarCatalogo();
    await catalogoEnCache();
    const r = await comprar([{ productoId: slug, cantidad: 3 }]);
    expect(r.status, JSON.stringify(r.body)).toBe(201);
    expect((await leerProducto(slug)).p?.stock).toBe(5);

    await catalogoEnCache();
    await dueno.patch(`/v1/admin/pedidos/${r.body.numero}`).send({ estado: 'cancelado' }).expect(200);
    expect((await leerProducto(slug)).p?.stock).toBe(8);

    const otro = await comprar([{ productoId: slug, cantidad: 2 }], 'pedro@correo.cl');
    expect(otro.status, JSON.stringify(otro.body)).toBe(201);
    await catalogoEnCache();
    expect((await leerProducto(slug)).p?.stock).toBe(6);
    await PedidoModel.updateOne({ numero: otro.body.numero }, { $set: { venceEn: new Date(Date.now() - 1000) } });
    await liberarVencidos();
    expect((await leerProducto(slug)).p?.stock).toBe(8);
  });

  it('sincronización con el sistema del local (proveedor falso): precio y stock', async () => {
    const slug = 'motor-baterias-06';
    await ProductoModel.updateMany({}, { $set: { manual: true } }); // solo se sincroniza el de la prueba
    await ProductoModel.updateOne({ slug }, { $set: { sku: 'CACHE-1', precio: 10_000, stock: 4, manual: false }, $unset: { precioOferta: 1 } });
    invalidarCatalogo();
    proveedor.fijarProductos([{ sku: 'CACHE-1', precio: 13_500, stock: 7 }]);
    expect((await catalogoEnCache()).productos.find((p) => p.id === slug)).toMatchObject({ precio: 10_000, stock: 4 });
    const s = await dueno.post('/v1/admin/inventario-externo/sincronizar').expect(200);
    expect(s.body.actualizados).toBe(1);
    expect((await leerProducto(slug)).p).toMatchObject({ precio: 13_500, stock: 7 });

    // Solo el precio (el stock ya está igual): también invalida
    proveedor.fijarProductos([{ sku: 'CACHE-1', precio: 12_000, stock: 7 }]);
    await catalogoEnCache();
    await dueno.post('/v1/admin/inventario-externo/sincronizar').expect(200);
    expect((await leerProducto(slug)).p).toMatchObject({ precio: 12_000, stock: 7 });
    await ProductoModel.updateMany({}, { $set: { manual: false } });
  });

  it('editor del sitio', async () => {
    const leer = () => supertest(app).get('/v1/sitio').expect(200);
    await leer();
    expect((await leer()).headers['x-cache']).toBe('HIT');
    const actual = (await dueno.get('/v1/admin/sitio').expect(200)).body.contenido as Sitio;
    const anuncio = 'Despacho a todo Chile: te cotizamos el envío antes de pagar (prueba de caché)';
    await dueno.put('/v1/admin/sitio').send({ ...actual, comercial: { ...actual.comercial, anuncio } }).expect(200);
    const despues = await leer();
    expect(despues.headers['x-cache']).toBe('MISS');
    expect(despues.body.contenido.comercial.anuncio).toBe(anuncio);
  });
});

describe('el checkout no lee de la caché', () => {
  it('crear un pedido usa el precio y el stock de MongoDB aunque la caché tenga valores viejos', async () => {
    const slug = 'motor-baterias-07';
    await ProductoModel.updateOne({ slug }, { $set: { precio: 20_000, stock: 10 }, $unset: { precioOferta: 1 } });
    invalidarCatalogo();
    await catalogoEnCache();
    // Cambio directo en la base, sin invalidar (como desde otra instancia): la caché queda vieja
    await ProductoModel.updateOne({ slug }, { $set: { precio: 25_000, stock: 1 } });
    const viejo = await leerProducto(slug);
    expect(viejo.cache).toBe('HIT');
    expect(viejo.p).toMatchObject({ precio: 20_000, stock: 10 });

    // La caché dice 10 unidades, pero en la base queda 1: el pedido de 2 se rechaza con el stock real
    const sinStock = await comprar([{ productoId: slug, cantidad: 2 }], 'ana@correo.cl');
    expect(sinStock.status).toBe(409);
    expect(sinStock.body.error).toMatch(/quedan 1/);

    // El pedido de 1 se cobra al precio real (25.000), no al de la caché (20.000)
    const ok = await comprar([{ productoId: slug, cantidad: 1 }], 'ana@correo.cl');
    expect(ok.status, JSON.stringify(ok.body)).toBe(201);
    const d = await PedidoModel.findOne({ numero: ok.body.numero }).lean();
    expect(d!.lineas[0]).toMatchObject({ productoId: slug, precioUnitario: 25_000, cantidad: 1 });
    expect(d!.total).toBe(25_000);
    expect((await ProductoModel.findOne({ slug }).lean())!.stock).toBe(0);
    // Y el pedido invalidó la caché: la tienda ya ve el dato real
    expect((await leerProducto(slug)).p).toMatchObject({ precio: 25_000, stock: 0 });
  });
});
