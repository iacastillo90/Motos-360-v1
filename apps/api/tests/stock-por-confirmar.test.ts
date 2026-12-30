/**
 * Stock de muestra (8.6): los productos del catálogo inicial sin SKU no publican su stock inventado ni se venden
 * en línea hasta que alguien lo confirma (decisión de Andres, 24-dic-2026).
 */
import { beforeEach, describe, expect, it } from 'vitest';
import type { CatalogoPublico, Producto } from '@motos360/shared';
import mongoose from 'mongoose';
import { invalidarCatalogo } from '../src/modules/catalogo/cache-publica';
import { ProductoModel } from '../src/modules/catalogo/producto.model';
import { MovimientoModel } from '../src/modules/inventario/movimiento.model';
import { SitioModel } from '../src/modules/sitio/sitio.model';
import { cargarCatalogoInicial } from '../src/seed/seed';
import { crearProveedorFalso } from '../src/modules/inventario-externo/proveedor-falso';
import { sincronizarCon } from '../src/modules/inventario-externo/sincronizacion.service';
import { crearApp } from '../src/app';
import { leerEnv } from '../src/config/env';
import { crearLogger } from '../src/lib/logger';
import { ORIGEN, app, cliente, conRol } from './ayuda';

const S = 'motor-bujias-05';
const publico = async (id = S) => ((await cliente().get('/v1/catalogo').expect(200)).body as CatalogoPublico).productos.find((p) => p.id === id) as Producto;
/** Con pago simulado: sin pasarela la API responde 503 antes de mirar los productos. */
const conPago = () =>
  crearApp({ env: leerEnv({ NODE_ENV: 'test', PAGO_SIMULADO: 'true', MONGODB_URI: 'mongodb://x', JWT_SECRET: 'p'.repeat(40), CORS_ORIGINS: ORIGEN, TIENDA_URL: ORIGEN, API_PUBLIC_URL: 'http://localhost:4000' }), log: crearLogger('silent', false), factorLimites: 100 });
const comprar = () =>
  cliente(conPago()).post('/v1/pedidos').send({
    items: [{ productoId: S, cantidad: 1 }],
    cliente: { nombre: 'María González', email: 'maria@correo.cl', telefono: '+56 9 1234 5678', rut: '12.345.678-5' },
    despacho: { tipo: 'retiro' },
    aceptaTerminos: true,
  });

beforeEach(async () => {
  await mongoose.connection.dropDatabase();
  await cargarCatalogoInicial({ edicionesDueno: true });
  await ProductoModel.updateOne({ slug: S }, { $set: { oculto: false, stock: 18 } });
  await SitioModel.updateOne({ _id: 'principal' }, { $set: { 'contenido.tienda.ventaEnLinea': true } });
  invalidarCatalogo();
});

describe('stock por confirmar', () => {
  it('no publica el número en el catálogo ni en la ficha', async () => {
    expect(await publico()).toMatchObject({ stock: 0, stockPorConfirmar: true });
    expect((await cliente().get(`/v1/productos/${S}`).expect(200)).body).toMatchObject({ stock: 0, stockPorConfirmar: true });
  });

  it('no se vende en línea y no descuenta stock', async () => {
    const r = await comprar().expect(409);
    expect(JSON.stringify(r.body)).toContain('disponibilidad');
    expect((await ProductoModel.findOne({ slug: S }).lean())!.stock).toBe(18);
  });

  it('el MCP dice que hay que consultarla (null), no que está agotado', async () => {
    const r = await cliente().post('/mcp').set('Accept', 'application/json, text/event-stream')
      .send({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'ver_producto', arguments: { id: S } } }).expect(200);
    expect(r.body.result.structuredContent.disponible).toBeNull();
  });

  it('un SKU que ya venía en el catálogo inicial, sin stock del Excel del dueño, no lo confirma', async () => {
    const conSku = await ProductoModel.find({ slug: { $in: ['repuestos-frenos-08', 'repuestos-frenos-13'] } }).lean();
    expect(conSku.map((p) => p.sku).sort()).toEqual(['2685', '8580']);
    for (const p of conSku) expect(await publico(p.slug)).toMatchObject({ stock: 0, stockPorConfirmar: true });
    // Guardar la ficha manda el mismo SKU: sigue por confirmar
    const dueno = await conRol('dueno', app());
    const f = await dueno.patch('/v1/admin/items/producto/repuestos-frenos-08/ficha').send({ sku: '2685', stockMinimo: 2 }).expect(200);
    expect(f.body.stockPorConfirmar).toBe(true);
  });

  it('al ponerle SKU en el panel se publica el stock', async () => {
    const dueno = await conRol('dueno', app());
    await dueno.patch(`/v1/admin/items/producto/${S}/ficha`).send({ sku: 'NUEVO-8783' }).expect(200);
    const p = await publico();
    expect(p.stock).toBe(18);
    expect(p).not.toHaveProperty('stockPorConfirmar');
  });

  it('escribir el stock en la ficha lo confirma; una entrada no', async () => {
    const dueno = await conRol('dueno', app());
    const e = await dueno.post(`/v1/admin/inventario/${S}/movimientos`).send({ tipo: 'entrada', cantidad: 2, motivo: 'Factura 1' }).expect(201);
    expect(e.body.item).toMatchObject({ stockPorConfirmar: true, ficha: { stock: 20 } });
    const f = await dueno.patch(`/v1/admin/items/producto/${S}/ficha`).send({ stock: 7 }).expect(200);
    expect(f.body.ficha.stock).toBe(7);
    expect(f.body).not.toHaveProperty('stockPorConfirmar');
    expect(await publico()).toMatchObject({ stock: 7 });
  });

  it('escribir el mismo número que traía la muestra también lo confirma, sin anotar un ajuste', async () => {
    const dueno = await conRol('dueno', app());
    const f = await dueno.patch(`/v1/admin/items/producto/${S}/ficha`).send({ stock: 18 }).expect(200);
    expect(f.body.ficha.stock).toBe(18);
    expect(f.body).not.toHaveProperty('stockPorConfirmar');
    const p = await publico();
    expect(p.stock).toBe(18);
    expect(p).not.toHaveProperty('stockPorConfirmar');
    expect(await MovimientoModel.countDocuments({ producto: S })).toBe(0);
  });

  it('guardar la ficha sin escribir el stock no lo confirma', async () => {
    const dueno = await conRol('dueno', app());
    const f = await dueno.patch(`/v1/admin/items/producto/${S}/ficha`).send({ stockMinimo: 2 }).expect(200);
    expect(f.body.stockPorConfirmar).toBe(true);
    expect(await publico()).toMatchObject({ stock: 0, stockPorConfirmar: true });
  });

  it('la sincronización con el sistema del local lo confirma, aunque traiga el mismo número', async () => {
    const { stock, precio } = (await ProductoModel.findOne({ slug: 'repuestos-frenos-08' }).lean())!;
    await sincronizarCon(crearProveedorFalso({ productos: [{ sku: '2685', precio, stock }] }), 'prueba@motos360.cl');
    const p = await publico('repuestos-frenos-08');
    expect(p.stock).toBe(stock);
    expect(p).not.toHaveProperty('stockPorConfirmar');
  });
});
