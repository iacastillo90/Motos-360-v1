import { createHmac } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import express from 'express';
import supertest from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { PERMISOS_POR_ROL, type NuevoPedido, type Permiso } from '@motos360/shared';
import { crearApp } from '../src/app';
import { leerEnv } from '../src/config/env';
import type { Cartero, Correo } from '../src/lib/correo';
import { crearLogger } from '../src/lib/logger';
import { ProductoModel } from '../src/modules/catalogo/producto.model';
import { EnvioCorreoModel } from '../src/modules/correos/tope-destinatario';
import { crearMercadoPago } from '../src/modules/pedidos/pasarela';
import { PedidoModel } from '../src/modules/pedidos/pedido.model';
import { liberarVencidos } from '../src/modules/pedidos/pedidos.service';
import { SitioModel } from '../src/modules/sitio/sitio.model';
import { cargarCatalogoInicial } from '../src/seed/seed';
import { ADMIN, ORIGEN, conRol } from './ayuda';
import { crearOActualizarAdmin } from '../src/modules/auth/auth.service';

/* ---------- Mercado Pago falso ---------- */
const mp = { preferencias: [] as Record<string, unknown>[], pagos: new Map<string, Record<string, unknown>>(), auth: [] as string[] };
const servidorMp = express()
  .use(express.json())
  .post('/checkout/preferences', (req, res) => {
    mp.auth.push(String(req.get('authorization')));
    mp.preferencias.push(req.body);
    const id = `pref-${mp.preferencias.length}`;
    res.status(201).json({ id, init_point: `https://www.mercadopago.cl/checkout/v1/redirect?pref_id=${id}`, sandbox_init_point: `https://sandbox.mercadopago.cl/checkout/v1/redirect?pref_id=${id}` });
  })
  .get('/v1/payments/:id', (req, res) => {
    const p = mp.pagos.get(req.params.id);
    if (!p) return void res.status(404).json({ message: 'not found' });
    res.json(p);
  })
  .listen(0, '127.0.0.1');
const MP_URL = () => `http://127.0.0.1:${(servidorMp.address() as AddressInfo).port}`;
const SECRETO = 'secreto-de-webhook';

const correos: Correo[] = [];
const cartero: Cartero = { activo: true, enviar: async (c) => void correos.push(c) };
const env = () =>
  leerEnv({
    NODE_ENV: 'test',
    MONGODB_URI: 'mongodb://x',
    JWT_SECRET: 'p'.repeat(40),
    CORS_ORIGINS: ORIGEN,
    TIENDA_URL: 'https://motos360.cl',
    API_PUBLIC_URL: 'https://api.motos360.cl',
    MP_ACCESS_TOKEN: 'TEST-123',
    MP_WEBHOOK_SECRET: SECRETO,
    MP_API_URL: MP_URL(),
    AVISO_SOLICITUDES_A: 'dueno@motos360.cl',
    // Estas pruebas dejan muchos pedidos sin pagar desde la misma IP; el tope de 2 se prueba en vencer-reservas.test.ts
    PEDIDOS_PENDIENTES_MAX: '1000',
  });
let app: ReturnType<typeof crearApp>;
const tienda = () => supertest(app);
const conOrigen = (r: supertest.Test) => r.set('Origin', ORIGEN).set('X-Motos360', '1');

const pedidoBase = (extra: Partial<NuevoPedido> = {}): NuevoPedido => ({
  items: [{ productoId: 'motor-baterias-02', cantidad: 1 }],
  cliente: { nombre: 'María González', email: 'maria@correo.cl', telefono: '+56 9 1234 5678', rut: '12.345.678-5' },
  // Retiro en el local: se paga de inmediato (el despacho se cotiza primero, ver "despacho cotizado")
  despacho: { tipo: 'retiro' },
  aceptaTerminos: true,
  ...extra,
});
const DESPACHO = { tipo: 'despacho' as const, direccion: 'Av. Siempre Viva 742', comuna: 'Ñuñoa', region: 'Metropolitana de Santiago' as const };
const crear = (p: unknown) => conOrigen(tienda().post('/v1/pedidos')).send(p as object);
/** Los correos salen sin hacer esperar al cliente: se les da un momento. */
const correosListos = () => new Promise((r) => setTimeout(r, 150));
const stock = async (slug: string) => (await ProductoModel.findOne({ slug }).lean())!.stock;

/** Mercado Pago registra un pago y avisa al webhook, firmado como lo hace Mercado Pago. */
async function pagar(numero: string, total: number, status = 'approved', monto = total) {
  const id = String(1_000_000 + mp.pagos.size);
  mp.pagos.set(id, { id: Number(id), status, status_detail: status === 'approved' ? 'accredited' : 'cc_rejected_other_reason', external_reference: numero, transaction_amount: monto, currency_id: 'CLP', date_approved: status === 'approved' ? new Date().toISOString() : null });
  const ts = String(Math.floor(Date.now() / 1000));
  const v1 = createHmac('sha256', SECRETO).update(`id:${id};request-id:req-${id};ts:${ts};`).digest('hex');
  const r = await tienda().post(`/v1/pagos/mercadopago/aviso?type=payment&data.id=${id}`).set('x-signature', `ts=${ts},v1=${v1}`).set('x-request-id', `req-${id}`).send({ type: 'payment', data: { id } });
  return { id, r };
}

describe('pedidos con Mercado Pago', () => {
  beforeAll(async () => {
    await cargarCatalogoInicial();
    await ProductoModel.updateMany({ slug: /^motor-baterias-/ }, { $set: { stock: 500 } });
    // La venta en línea parte apagada: el dueño la enciende cuando configura Mercado Pago
    await SitioModel.updateOne({ _id: 'principal' }, { $set: { 'contenido.tienda.ventaEnLinea': true } });
    await crearOActualizarAdmin(ADMIN.email, ADMIN.clave);
    app = crearApp({ env: env(), log: crearLogger('silent', false), factorLimites: 100, cartero });
  });
  beforeEach(async () => {
    await correosListos();
    correos.length = 0;
    // Todas las pruebas usan el mismo correo de cliente: cada una parte sin correos automáticos
    // contados (el tope por destinatario del hallazgo M5 se prueba en correos-tope.test.ts)
    await EnvioCorreoModel.deleteMany({});
  });
  afterAll(() => {
    servidorMp.close();
  });

  it('crea el pedido con los precios de la base, guarda el stock y arma el cobro en Mercado Pago', async () => {
    const antes = await stock('motor-baterias-02');
    // El navegador no puede imponer precios: el esquema ni siquiera los acepta
    await crear({ ...pedidoBase(), items: [{ productoId: 'motor-baterias-02', cantidad: 1, precio: 1 }] }).expect(400);

    const r = await crear(pedidoBase()).expect(201);
    expect(r.body.numero).toMatch(/^P-\d{4}-\d{4}$/);
    // Retiro en el local: sin despacho y con el pago inmediato
    expect(r.body).toMatchObject({ total: 34000, estado: 'pendiente-pago' });
    expect(r.body.urlPago).toMatch(/^https:\/\/sandbox\.mercadopago\.cl\//);
    expect(await stock('motor-baterias-02')).toBe(antes - 1);

    const pref = mp.preferencias.at(-1)!;
    expect(mp.auth.at(-1)).toBe('Bearer TEST-123');
    expect(pref.external_reference).toBe(r.body.numero);
    expect(pref.items).toEqual([expect.objectContaining({ id: 'motor-baterias-02', quantity: 1, unit_price: 34000, currency_id: 'CLP' })]);
    expect(pref.notification_url).toBe('https://api.motos360.cl/v1/pagos/mercadopago/aviso?source_news=webhooks');
    expect((pref.back_urls as { success: string }).success).toBe(`https://motos360.cl/pedido/${r.body.numero}?t=${r.body.token}`);

    await correosListos();

    expect(correos.map((c) => c.para[0])).toEqual(['maria@correo.cl']);
    await correosListos();
    expect(correos[0].texto).toContain(`https://motos360.cl/pedido/${r.body.numero}?t=${r.body.token}`);
  });

  it('el cliente ve su pedido solo con el enlace privado', async () => {
    const { body } = await crear(pedidoBase()).expect(201);
    const r = await tienda().get(`/v1/pedidos/${body.numero}?t=${body.token}`).expect(200);
    expect(r.body).toMatchObject({ numero: body.numero, estado: 'pendiente-pago', total: body.total, despacho: { tipo: 'retiro' }, pideFactura: false });
    expect(r.body.cliente).toEqual({ nombre: 'María González', email: 'maria@correo.cl' });
    expect(r.body).not.toHaveProperty('token');
    await tienda().get(`/v1/pedidos/${body.numero}?t=${'x'.repeat(32)}`).expect(404);
    await tienda().get(`/v1/pedidos/${body.numero}`).expect(404);
  });

  it('el aviso de Mercado Pago deja el pedido pagado una sola vez y avisa al cliente y al dueño', async () => {
    const { body } = await crear(pedidoBase()).expect(201);
    await correosListos();
    correos.length = 0;
    const { id, r } = await pagar(body.numero, body.total);
    expect(r.status).toBe(200);
    const d = await PedidoModel.findOne({ numero: body.numero }).lean();
    expect(d).toMatchObject({ estado: 'pagado', pago: { estado: 'approved', idPago: id } });
    await correosListos();
    expect(correos.map((c) => c.para[0]).sort()).toEqual(['dueno@motos360.cl', 'maria@correo.cl']);
    // Mercado Pago repite avisos: no se duplica nada
    correos.length = 0;
    await tienda().post(`/v1/pagos/mercadopago/aviso?type=payment&data.id=${id}`).set('x-signature', 'ts=1,v1=malo').expect(401);
    const ts = '1';
    const v1 = createHmac('sha256', SECRETO).update(`id:${id};ts:${ts};`).digest('hex');
    await tienda().post(`/v1/pagos/mercadopago/aviso?type=payment&data.id=${id}`).set('x-signature', `ts=${ts},v1=${v1}`).expect(200);
    await correosListos();
    expect(correos).toHaveLength(0);
  });

  it('un pago por otro monto o rechazado no deja el pedido pagado', async () => {
    const a = (await crear(pedidoBase()).expect(201)).body;
    await pagar(a.numero, a.total, 'approved', a.total - 1000);
    let d = await PedidoModel.findOne({ numero: a.numero }).lean();
    expect(d?.estado).toBe('pendiente-pago');
    expect(d?.nota).toMatch(/no coincide/);

    const b = (await crear(pedidoBase()).expect(201)).body;
    await pagar(b.numero, b.total, 'rejected');
    d = await PedidoModel.findOne({ numero: b.numero }).lean();
    expect(d).toMatchObject({ estado: 'pendiente-pago', pago: { estado: 'rejected' } });
  });

  it('al volver de Mercado Pago la tienda confirma el pago aunque el aviso no haya llegado', async () => {
    const { body } = await crear(pedidoBase()).expect(201);
    const id = '7777777';
    mp.pagos.set(id, { id: 7777777, status: 'approved', external_reference: body.numero, transaction_amount: body.total, currency_id: 'CLP', date_approved: new Date().toISOString() });
    const r = await conOrigen(tienda().post(`/v1/pedidos/${body.numero}/verificar?t=${body.token}`)).send({ idPago: id }).expect(200);
    expect(r.body.estado).toBe('pagado');
    // Un pago de otro pedido no sirve
    const otro = (await crear(pedidoBase()).expect(201)).body;
    const r2 = await conOrigen(tienda().post(`/v1/pedidos/${otro.numero}/verificar?t=${otro.token}`)).send({ idPago: id }).expect(200);
    expect(r2.body.estado).toBe('pendiente-pago');
  });

  it('sin stock suficiente no crea nada y no toca el stock', async () => {
    await ProductoModel.updateOne({ slug: 'motor-baterias-03' }, { $set: { stock: 1 } });
    const r = await crear(pedidoBase({ items: [{ productoId: 'motor-baterias-02', cantidad: 1 }, { productoId: 'motor-baterias-03', cantidad: 2 }] })).expect(409);
    expect(r.body.error).toMatch(/No queda stock suficiente/);
    expect(await stock('motor-baterias-03')).toBe(1);
  });

  it('productos ocultos, sin precio o que no existen no se pueden comprar', async () => {
    await ProductoModel.updateOne({ slug: 'motor-baterias-04' }, { $set: { oculto: true } });
    await crear(pedidoBase({ items: [{ productoId: 'motor-baterias-04', cantidad: 1 }] })).expect(409);
    await crear(pedidoBase({ items: [{ productoId: 'no-existe', cantidad: 1 }] })).expect(409);
    await ProductoModel.updateOne({ slug: 'motor-baterias-05' }, { $set: { precio: 0 } });
    const r = await crear(pedidoBase({ items: [{ productoId: 'motor-baterias-05', cantidad: 1 }] })).expect(409);
    expect(r.body.error).toMatch(/WhatsApp/);
  });

  it('valida los datos del cliente y del despacho', async () => {
    const r = await crear(pedidoBase({ cliente: { nombre: 'Ma', email: 'no', telefono: '1', rut: '12.345.678-9' }, despacho: { tipo: 'despacho' } })).expect(400);
    expect(Object.keys(r.body.campos)).toEqual(expect.arrayContaining(['cliente.nombre', 'cliente.email', 'cliente.telefono', 'cliente.rut', 'despacho.direccion', 'despacho.comuna', 'despacho.region']));
    await crear({ ...pedidoBase(), aceptaTerminos: false }).expect(400);
  });

  it('un pedido que vence sin pago se anula y devuelve el stock', async () => {
    const antes = await stock('motor-baterias-07');
    const { body } = await crear(pedidoBase({ items: [{ productoId: 'motor-baterias-07', cantidad: 3 }] })).expect(201);
    expect(await stock('motor-baterias-07')).toBe(antes - 3);
    await PedidoModel.updateOne({ numero: body.numero }, { $set: { venceEn: new Date(Date.now() - 1000) } });
    expect(await liberarVencidos()).toBeGreaterThanOrEqual(1);
    expect(await stock('motor-baterias-07')).toBe(antes);
    expect((await PedidoModel.findOne({ numero: body.numero }).lean())?.estado).toBe('cancelado');
    // Correr de nuevo no devuelve el stock dos veces
    await liberarVencidos();
    expect(await stock('motor-baterias-07')).toBe(antes);
  });

  it('con la venta en línea apagada no se aceptan pedidos', async () => {
    await SitioModel.updateOne({ _id: 'principal' }, { $set: { 'contenido.tienda.ventaEnLinea': false } });
    const r = await crear(pedidoBase()).expect(403);
    expect(r.body.error).toMatch(/WhatsApp/);
    await SitioModel.updateOne({ _id: 'principal' }, { $set: { 'contenido.tienda.ventaEnLinea': true } });
  });

  it('el panel lista los pedidos, los despacha con seguimiento y avisa al cliente', async () => {
    const c = supertest.agent(app);
    c.set('Origin', ORIGEN).set('X-Motos360', '1');
    await c.post('/v1/auth/login').send(ADMIN).expect(200);
    const creado = (await crear(pedidoBase({ despacho: DESPACHO })).expect(201)).body;
    const body = (await c.post(`/v1/admin/pedidos/${creado.numero}/cotizacion`).send({ costo: 3990, forma: 'Starken a domicilio' }).expect(200)).body;
    await pagar(body.numero, body.total);

    const lista = await c.get('/v1/admin/pedidos?estado=pagado').expect(200);
    expect(lista.body.pedidos.some((p: { numero: string }) => p.numero === body.numero)).toBe(true);
    expect(lista.body.porEstado.pagado).toBeGreaterThanOrEqual(1);
    // El SKU queda guardado en el pedido y sirve para buscarlo
    await PedidoModel.updateOne({ numero: body.numero }, { $set: { 'lineas.0.sku': 'BUSCA-77' } });
    const porSku = await c.get('/v1/admin/pedidos?q=busca-77').expect(200);
    expect(porSku.body.pedidos.map((p: { numero: string }) => p.numero)).toEqual([body.numero]);
    const uno = await c.get(`/v1/admin/pedidos/${body.numero}`).expect(200);
    expect(uno.body.cliente).toMatchObject({ telefono: '+56 9 1234 5678', rut: '12.345.678-5' });

    // Sin boleta registrada no sale (3.5A)
    expect(uno.body.documentoPendiente).toBe('boleta');
    await c.patch(`/v1/admin/pedidos/${body.numero}`).send({ estado: 'despachado', seguimiento: { empresa: 'Starken', codigo: 'ABC123' } }).expect(409);
    await c.post(`/v1/admin/pedidos/${body.numero}/documentos`).send({ tipo: 'boleta', folio: 1001, fecha: '2026-12-20' }).expect(201);
    // Sin código de seguimiento no se puede marcar despachado
    await c.patch(`/v1/admin/pedidos/${body.numero}`).send({ estado: 'despachado' }).expect(400);
    await correosListos();
    correos.length = 0;
    const r = await c.patch(`/v1/admin/pedidos/${body.numero}`).send({ estado: 'despachado', seguimiento: { empresa: 'Starken', codigo: 'ABC123' } }).expect(200);
    expect(r.body.estado).toBe('despachado');
    expect(r.body.historial.map((h: { estado: string }) => h.estado)).toEqual(['por-cotizar', 'pendiente-pago', 'pagado', 'despachado']);
    await correosListos();
    expect(correos[0].para).toEqual(['maria@correo.cl']);
    await correosListos();
    expect(correos[0].texto).toContain('ABC123');
    // Un despachado no puede volver atrás
    await c.patch(`/v1/admin/pedidos/${body.numero}`).send({ estado: 'pagado' }).expect(409);
  });

  it('anular un pedido pagado desde el panel devuelve el stock', async () => {
    const c = supertest.agent(app);
    c.set('Origin', ORIGEN).set('X-Motos360', '1');
    await c.post('/v1/auth/login').send(ADMIN).expect(200);
    const antes = await stock('motor-baterias-02');
    const { body } = await crear(pedidoBase({ items: [{ productoId: 'motor-baterias-02', cantidad: 1 }] })).expect(201);
    await pagar(body.numero, body.total);
    await c.post(`/v1/admin/pedidos/${body.numero}/documentos`).send({ tipo: 'boleta', folio: 2001, fecha: '2026-12-20' }).expect(201);
    // Pagado y con boleta: anular exige la nota de crédito (3.5A)
    await c.patch(`/v1/admin/pedidos/${body.numero}`).send({ estado: 'cancelado' }).expect(409);
    expect(await stock('motor-baterias-02')).toBe(antes - 1);
    await c
      .patch(`/v1/admin/pedidos/${body.numero}`)
      .send({ estado: 'cancelado', notaCredito: { tipo: 'nota-credito', folio: 31, fecha: '2026-12-20', referencia: { tipo: 'boleta', folio: 2001 } } })
      .expect(200);
    expect(await stock('motor-baterias-02')).toBe(antes);
  });

  /* ---------- Checkout mixto: despacho cotizado (3.4) ---------- */

  it('despacho completo: por cotizar → cotizado (correo con el total y el enlace) → pagado', async () => {
    const vendedor = await conRol('vendedor', app);
    const antes = await stock('motor-baterias-02');
    const prefs = mp.preferencias.length;
    const creado = (await crear(pedidoBase({ items: [{ productoId: 'motor-baterias-02', cantidad: 2 }], despacho: DESPACHO })).expect(201)).body;
    // Sin cobro todavía: el pedido espera la cotización con el stock guardado
    expect(creado).toMatchObject({ estado: 'por-cotizar', urlPago: null, total: 68000 });
    expect(mp.preferencias.length).toBe(prefs);
    expect(await stock('motor-baterias-02')).toBe(antes - 2);
    const d = (await PedidoModel.findOne({ numero: creado.numero }).lean())!;
    expect(d).toMatchObject({ estado: 'por-cotizar', costoDespacho: 0, despachoPorPagar: false, despacho: { tipo: 'despacho', region: 'Metropolitana de Santiago' } });
    // Vence con horasParaCotizar (24 h por defecto)
    expect(Math.round((d.venceEn!.getTime() - d.creadoEn.getTime()) / 3600_000)).toBe(24);
    await correosListos();
    expect(correos).toHaveLength(1);
    expect(correos[0].asunto).toMatch(/cotizando el despacho/);
    expect(correos[0].texto).toContain('Todavía no te cobramos nada');
    expect(correos[0].texto).toContain(`https://motos360.cl/pedido/${creado.numero}?t=${creado.token}`);

    // El cliente ve que se está cotizando, sin botón de pago
    const pub = await tienda().get(`/v1/pedidos/${creado.numero}?t=${creado.token}`).expect(200);
    expect(pub.body).toMatchObject({ estado: 'por-cotizar', costoDespacho: 0 });
    expect(pub.body).not.toHaveProperty('urlPago');
    expect(pub.body.venceEn).toBeTruthy();

    // El vendedor cotiza (tiene pedidos.cotizar), pero no puede anular
    await vendedor.patch(`/v1/admin/pedidos/${creado.numero}`).send({ estado: 'cancelado' }).expect(403);
    await vendedor.post(`/v1/admin/pedidos/${creado.numero}/cotizacion`).send({ costo: -5, forma: '' }).expect(400);
    correos.length = 0;
    const cot = await vendedor
      .post(`/v1/admin/pedidos/${creado.numero}/cotizacion`)
      .send({ costo: 4990, forma: 'Starken a domicilio', nota: 'Llega en 2 a 3 días hábiles.' })
      .expect(200);
    expect(cot.body).toMatchObject({
      estado: 'pendiente-pago',
      costoDespacho: 4990,
      total: 68000 + 4990,
      cotizacion: { costo: 4990, forma: 'Starken a domicilio', nota: 'Llega en 2 a 3 días hábiles.', por: 'vendedor@motos360.cl' },
      enlace: `https://motos360.cl/pedido/${creado.numero}?t=${creado.token}`,
    });
    expect(cot.body.historial.at(-1)).toMatchObject({ estado: 'pendiente-pago', por: 'vendedor@motos360.cl' });
    // El plazo ahora es el de pagar (2 h)
    const venceEn = new Date(cot.body.venceEn).getTime();
    expect(venceEn - Date.now()).toBeGreaterThan(1.9 * 3600_000);
    expect(venceEn - Date.now()).toBeLessThan(2.1 * 3600_000);
    // El cobro incluye el despacho cotizado
    const pref = mp.preferencias.at(-1)!;
    expect(pref.external_reference).toBe(creado.numero);
    expect(pref.items).toEqual([expect.objectContaining({ id: 'motor-baterias-02', quantity: 2 }), expect.objectContaining({ id: 'despacho', unit_price: 4990 })]);

    // Correo "Tu cotización de despacho está lista" con el total y el enlace privado
    await correosListos();
    expect(correos).toHaveLength(1);
    expect(correos[0].para).toEqual(['maria@correo.cl']);
    expect(correos[0].asunto).toBe(`Tu cotización de despacho está lista: pedido ${creado.numero}`);
    expect(correos[0].texto).toContain('$72.990');
    expect(correos[0].texto).toContain('Starken a domicilio');
    expect(correos[0].texto).toContain(`https://motos360.cl/pedido/${creado.numero}?t=${creado.token}`);
    expect(correos[0].html).toContain('Pagar mi pedido');

    // El panel entrega el texto del correo y el enlace para copiarlos (WhatsApp)
    const msj = await vendedor.get(`/v1/admin/pedidos/${creado.numero}/mensaje`).expect(200);
    expect(msj.body).toMatchObject({ correo: 'pedido-cotizado', enlace: `https://motos360.cl/pedido/${creado.numero}?t=${creado.token}` });
    expect(msj.body.texto).toContain('$72.990');

    // El cliente ve el botón de pago; cotizar de nuevo no se puede
    const pub2 = await tienda().get(`/v1/pedidos/${creado.numero}?t=${creado.token}`).expect(200);
    expect(pub2.body).toMatchObject({ estado: 'pendiente-pago', total: 72990, cotizacion: { forma: 'Starken a domicilio', costo: 4990 } });
    expect(pub2.body.urlPago).toMatch(/mercadopago/);
    expect(pub2.body.cotizacion).not.toHaveProperty('por');
    await vendedor.post(`/v1/admin/pedidos/${creado.numero}/cotizacion`).send({ costo: 1, forma: 'Otra' }).expect(409);

    // Un pago por el total sin el despacho no sirve; por el total cotizado, sí
    await pagar(creado.numero, 68000);
    expect((await PedidoModel.findOne({ numero: creado.numero }).lean())!.estado).toBe('pendiente-pago');
    await pagar(creado.numero, 72990);
    expect((await PedidoModel.findOne({ numero: creado.numero }).lean())!).toMatchObject({ estado: 'pagado', pago: { estado: 'approved' } });
    expect(await stock('motor-baterias-02')).toBe(antes - 2);
  });

  it('sin el permiso pedidos.cotizar se recibe 403 y el pedido no cambia', async () => {
    const vendedor = await conRol('vendedor', app);
    const creado = (await crear(pedidoBase({ despacho: DESPACHO })).expect(201)).body;
    const lista = PERMISOS_POR_ROL.vendedor as Permiso[];
    const i = lista.indexOf('pedidos.cotizar');
    lista.splice(i, 1);
    try {
      const r = await vendedor.post(`/v1/admin/pedidos/${creado.numero}/cotizacion`).send({ costo: 4990, forma: 'Starken' }).expect(403);
      expect(r.body.error).toMatch(/no tiene permiso/);
    } finally {
      lista.splice(i, 0, 'pedidos.cotizar');
    }
    expect((await PedidoModel.findOne({ numero: creado.numero }).lean())!.estado).toBe('por-cotizar');
    // Sin sesión, 401
    await conOrigen(tienda().post(`/v1/admin/pedidos/${creado.numero}/cotizacion`)).send({ costo: 4990, forma: 'Starken' }).expect(401);
  });

  it('envío por pagar en destino: apagado por defecto; encendido, el pedido va directo al pago de los productos', async () => {
    const r = await crear(pedidoBase({ despacho: { ...DESPACHO, porPagarEnDestino: true } })).expect(400);
    expect(r.body.campos).toHaveProperty(['despacho.porPagarEnDestino']);
    await SitioModel.updateOne({ _id: 'principal' }, { $set: { 'contenido.tienda.envioPorPagarEnDestino': true } });
    try {
      const { body } = await crear(pedidoBase({ despacho: { ...DESPACHO, porPagarEnDestino: true } })).expect(201);
      expect(body).toMatchObject({ estado: 'pendiente-pago', total: 34000 });
      expect(body.urlPago).toMatch(/mercadopago/);
      const pub = await tienda().get(`/v1/pedidos/${body.numero}?t=${body.token}`).expect(200);
      expect(pub.body).toMatchObject({ despachoPorPagar: true, costoDespacho: 0, despacho: { tipo: 'despacho' } });
      // Sin marcarlo, el despacho igual se cotiza
      expect((await crear(pedidoBase({ despacho: DESPACHO })).expect(201)).body.estado).toBe('por-cotizar');
    } finally {
      await SitioModel.updateOne({ _id: 'principal' }, { $set: { 'contenido.tienda.envioPorPagarEnDestino': false } });
    }
  });

  it('una tienda con la versión anterior en caché (rm, regiones) crea un despacho por cotizar', async () => {
    const rm = (await crear(pedidoBase({ despacho: { tipo: 'rm', direccion: 'Av. Siempre Viva 742', comuna: 'Ñuñoa' } })).expect(201)).body;
    expect(rm).toMatchObject({ estado: 'por-cotizar', total: 34000 });
    expect((await PedidoModel.findOne({ numero: rm.numero }).lean())!.despacho).toMatchObject({ tipo: 'despacho', region: 'Metropolitana de Santiago' });
    const reg = (await crear(pedidoBase({ despacho: { tipo: 'regiones', direccion: 'Calle 1 123', comuna: 'Temuco', region: 'La Araucanía' } })).expect(201)).body;
    expect(reg.estado).toBe('por-cotizar');
  });

  it('el panel exige sesión y la tienda la cabecera anti-CSRF', async () => {
    await supertest(app).get('/v1/admin/pedidos').set('Origin', ORIGEN).expect(401);
    await tienda().post('/v1/pedidos').set('Origin', ORIGEN).send(pedidoBase()).expect(403);
  });

  it('la firma de Mercado Pago se calcula como en su documentación', () => {
    const p = crearMercadoPago({ ...env(), MP_WEBHOOK_SECRET: 'abc' });
    const v1 = createHmac('sha256', 'abc').update('id:123;request-id:r1;ts:99;').digest('hex');
    expect(p.avisoValido({ firma: `ts=99,v1=${v1}`, idSolicitud: 'r1' }, '123')).toBe(true);
    expect(p.avisoValido({ firma: `ts=99,v1=${v1}`, idSolicitud: 'r2' }, '123')).toBe(false);
    expect(p.avisoValido({}, '123')).toBe(false);
  });
});

describe('pago simulado en desarrollo', () => {
  it('sin MP_ACCESS_TOKEN y fuera de producción, el pago se aprueba en una página de prueba', async () => {
    const dev = crearApp({
      env: leerEnv({ NODE_ENV: 'development', PAGO_SIMULADO: 'true', PEDIDOS_PENDIENTES_MAX: '1000', MONGODB_URI: 'mongodb://x', JWT_SECRET: 'p'.repeat(40), CORS_ORIGINS: ORIGEN, API_PUBLIC_URL: 'http://localhost:4000' }),
      log: crearLogger('silent', false),
      factorLimites: 100,
    });
    const r = await supertest(dev).post('/v1/pedidos').set('Origin', ORIGEN).set('X-Motos360', '1').send(pedidoBase()).expect(201);
    expect(r.body.urlPago).toMatch(/^http:\/\/localhost:4000\/v1\/pagos\/simulado\/P-/);
    const ruta = new URL(r.body.urlPago);
    const pagina = await supertest(dev).get(ruta.pathname + ruta.search).expect(200);
    expect(pagina.text).toContain('Aprobar pago');
    const vuelta = ruta.searchParams.get('vuelta')!;
    const red = await supertest(dev).post(ruta.pathname).type('form').send({ vuelta, resultado: 'approved' }).expect(303);
    const u = new URL(red.headers.location);
    expect(u.searchParams.get('status')).toBe('approved');
    const v = await supertest(dev).post(`/v1/pedidos/${r.body.numero}/verificar?t=${r.body.token}`).set('Origin', ORIGEN).set('X-Motos360', '1').send({ idPago: u.searchParams.get('payment_id') }).expect(200);
    expect(v.body.estado).toBe('pagado');
    // La vuelta tiene que ser a la tienda
    await supertest(dev).get(`${ruta.pathname}?vuelta=${encodeURIComponent('https://malo.example/pedido/x')}`).expect(400);
  });

  it('en producción sin Mercado Pago no se crea el pedido ni se toca el stock', async () => {
    const prod = crearApp({ env: leerEnv({ NODE_ENV: 'production', MONGODB_URI: 'mongodb://x', JWT_SECRET: 'p'.repeat(64), IP_HASH_SECRET: 'q'.repeat(64), CORS_ORIGINS: ORIGEN }), log: crearLogger('silent', false), factorLimites: 100 });
    const antes = await stock('motor-baterias-02');
    const r = await supertest(prod).post('/v1/pedidos').set('Origin', ORIGEN).set('X-Motos360', '1').send(pedidoBase()).expect(503);
    expect(r.body.error).toMatch(/WhatsApp/);
    expect(await stock('motor-baterias-02')).toBe(antes);
  });
});
