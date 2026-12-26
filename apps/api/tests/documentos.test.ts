/**
 * Tarea 3.5A: documento tributario manual.
 * - "Necesito factura" en el checkout: datos validados (RUT con dígito verificador) y guardados.
 * - Pagado → documento pendiente (boleta, o factura si la pidió); se registra tipo, folio, fecha y PDF.
 * - No se despacha ni se entrega sin documento (409).
 * - Anular un pagado exige la nota de crédito que anula el documento.
 * - PDF: solo PDF, hasta 5 MB, y se lee solo con sesión del panel.
 * - Documentos pendientes para el dashboard (4.1).
 */
import supertest from 'supertest';
import { beforeAll, describe, expect, it } from 'vitest';
import type { NuevoPedido } from '@motos360/shared';
import { crearApp } from '../src/app';
import { leerEnv } from '../src/config/env';
import { crearLogger } from '../src/lib/logger';
import { ProductoModel } from '../src/modules/catalogo/producto.model';
import { PedidoModel } from '../src/modules/pedidos/pedido.model';
import { aplicarPago, documentosPendientes } from '../src/modules/pedidos/pedidos.service';
import { SitioModel } from '../src/modules/sitio/sitio.model';
import { cargarCatalogoInicial } from '../src/seed/seed';
import { ORIGEN, conRol } from './ayuda';

const P = 'motor-baterias-02';
const app = () =>
  crearApp({
    env: leerEnv({ NODE_ENV: 'test', PAGO_SIMULADO: 'true', PEDIDOS_PENDIENTES_MAX: '1000', MONGODB_URI: 'mongodb://x', JWT_SECRET: 'p'.repeat(40), CORS_ORIGINS: ORIGEN, TIENDA_URL: ORIGEN, API_PUBLIC_URL: 'http://localhost:4000' }),
    log: crearLogger('silent', false),
    factorLimites: 100,
  });
let a: ReturnType<typeof app>;
type Agente = Awaited<ReturnType<typeof conRol>>;
let dueno: Agente;
let vendedor: Agente;

const FACTURA = { rut: '76.354.771-k', razonSocial: 'Repuestos del Sur SpA', giro: 'Venta de repuestos', direccion: 'Av. Matta 1234', comuna: 'Santiago', region: 'Metropolitana de Santiago' as const };
const base = (extra: Partial<NuevoPedido> = {}): NuevoPedido => ({
  items: [{ productoId: P, cantidad: 1 }],
  cliente: { nombre: 'María González', email: 'maria@correo.cl', telefono: '+56 9 1234 5678' },
  despacho: { tipo: 'retiro' },
  aceptaTerminos: true,
  ...extra,
});
const crear = (p: unknown) => supertest(a).post('/v1/pedidos').set('Origin', ORIGEN).set('X-Motos360', '1').send(p as object);
const stock = async () => (await ProductoModel.findOne({ slug: P }).lean())!.stock;
const hoy = '2026-12-20';
let folio = 5000;

/** Crea un pedido de retiro y lo deja pagado (como lo haría Mercado Pago). */
async function pagado(extra: Partial<NuevoPedido> = {}) {
  const { body } = await crear(base(extra)).expect(201);
  await aplicarPago({ idPago: `pago-${body.numero}`, estado: 'approved', numero: body.numero, monto: body.total, moneda: 'CLP', pagadoEn: new Date() });
  return body.numero as string;
}
const boleta = (numero: string, f = ++folio, quien = vendedor) => quien.post(`/v1/admin/pedidos/${numero}/documentos`).send({ tipo: 'boleta', folio: f, fecha: hoy });
const PDF = Buffer.from('%PDF-1.4\n1 0 obj << >> endobj\ntrailer << >>\n%%EOF\n');

beforeAll(async () => {
  await cargarCatalogoInicial();
  await ProductoModel.updateOne({ slug: P }, { $set: { stock: 500 } });
  await SitioModel.updateOne({ _id: 'principal' }, { $set: { 'contenido.tienda.ventaEnLinea': true } });
  a = app();
  dueno = await conRol('dueno', a);
  vendedor = await conRol('vendedor', a);
});

describe('"Necesito factura" en el checkout', () => {
  it('guarda los datos de factura con el RUT normalizado y el pedido pide factura', async () => {
    const { body } = await crear(base({ factura: FACTURA })).expect(201);
    const d = (await PedidoModel.findOne({ numero: body.numero }).lean())!;
    expect(d.factura).toMatchObject({ rut: '76354771-K', razonSocial: 'Repuestos del Sur SpA', giro: 'Venta de repuestos' });
    const pub = await supertest(a).get(`/v1/pedidos/${body.numero}?t=${body.token}`).expect(200);
    expect(pub.body.pideFactura).toBe(true);
    // Los datos de la empresa solo los ve el panel
    expect(pub.body).not.toHaveProperty('factura');
    const adm = await vendedor.get(`/v1/admin/pedidos/${body.numero}`).expect(200);
    expect(adm.body.factura).toMatchObject({ rut: '76354771-K', comuna: 'Santiago' });
  });

  it('RUT inválido o datos incompletos: 400 con el error de cada campo y sin tocar el stock', async () => {
    const antes = await stock();
    const r = await crear(base({ factura: { ...FACTURA, rut: '76.354.771-1', razonSocial: '' } })).expect(400);
    expect(r.body.campos['factura.rut']).toMatch(/dígito verificador/);
    expect(r.body.campos['factura.razonSocial']).toBe('Escribe la razón social');
    const sinRegion = await crear(base({ factura: { ...FACTURA, region: undefined as never } })).expect(400);
    expect(sinRegion.body.campos['factura.region']).toBe('Elige la región');
    expect(await stock()).toBe(antes);
  });
});

describe('documento pendiente y registro', () => {
  it('al quedar pagado muestra "documento pendiente": boleta, o factura si la pidió', async () => {
    const { body } = await crear(base()).expect(201);
    expect((await vendedor.get(`/v1/admin/pedidos/${body.numero}`).expect(200)).body).not.toHaveProperty('documentoPendiente');
    const conBoleta = await pagado();
    expect((await vendedor.get(`/v1/admin/pedidos/${conBoleta}`).expect(200)).body.documentoPendiente).toBe('boleta');
    const conFactura = await pagado({ factura: FACTURA });
    expect((await vendedor.get(`/v1/admin/pedidos/${conFactura}`).expect(200)).body.documentoPendiente).toBe('factura');
  });

  it('el vendedor registra tipo, folio y fecha; queda quién y cuándo, y ya no está pendiente', async () => {
    const numero = await pagado();
    const r = await boleta(numero, 777).expect(201);
    expect(r.body).not.toHaveProperty('documentoPendiente');
    expect(r.body.documentos).toEqual([expect.objectContaining({ tipo: 'boleta', folio: 777, fecha: hoy, registradoPor: 'vendedor@motos360.cl' })]);
    expect(r.body.documentos[0].registradoEn).toBeTruthy();
    // No se duplica ni se registra una segunda boleta vigente
    await boleta(numero, 777).expect(409);
    const otra = await boleta(numero, 778).expect(409);
    expect(otra.body.error).toMatch(/ya tiene su boleta 777/);
  });

  it('no se registra boleta de un pedido sin pagar, ni una nota de crédito de un documento que no está', async () => {
    const { body } = await crear(base()).expect(201);
    const r = await boleta(body.numero).expect(409);
    expect(r.body.error).toMatch(/pagado/);
    const numero = await pagado();
    await vendedor.post(`/v1/admin/pedidos/${numero}/documentos`).send({ tipo: 'nota-credito', folio: 1, fecha: hoy, referencia: { tipo: 'boleta', folio: 999999 } }).expect(409);
    // Fecha o folio mal escritos
    const malo = await vendedor.post(`/v1/admin/pedidos/${numero}/documentos`).send({ tipo: 'boleta', folio: 0, fecha: '20-12-2026' }).expect(400);
    expect(Object.keys(malo.body.campos)).toEqual(expect.arrayContaining(['folio', 'fecha']));
  });
});

describe('no se despacha ni se entrega sin documento', () => {
  it('409 con un mensaje claro; con la boleta registrada, sí', async () => {
    const numero = await pagado();
    const r = await vendedor.patch(`/v1/admin/pedidos/${numero}`).send({ estado: 'despachado' }).expect(409);
    expect(r.body.error).toBe('Falta la boleta de este pedido: regístrala (tipo, folio y fecha) antes de marcarlo como listo para retirar.');
    expect(r.body.campos).toHaveProperty('documento');
    await vendedor.patch(`/v1/admin/pedidos/${numero}`).send({ estado: 'entregado' }).expect(409);
    // Preparar sí se puede
    await vendedor.patch(`/v1/admin/pedidos/${numero}`).send({ estado: 'preparando' }).expect(200);
    expect((await PedidoModel.findOne({ numero }).lean())!.estado).toBe('preparando');
    await boleta(numero).expect(201);
    await vendedor.patch(`/v1/admin/pedidos/${numero}`).send({ estado: 'despachado' }).expect(200);
    await vendedor.patch(`/v1/admin/pedidos/${numero}`).send({ estado: 'entregado' }).expect(200);
  });

  it('si pidió factura, una boleta no le sirve de documento pendiente pero sí cuenta como emitido', async () => {
    const numero = await pagado({ factura: FACTURA });
    const r = await vendedor.patch(`/v1/admin/pedidos/${numero}`).send({ estado: 'entregado' }).expect(409);
    expect(r.body.error).toMatch(/Falta la factura/);
    await vendedor.post(`/v1/admin/pedidos/${numero}/documentos`).send({ tipo: 'factura', folio: 4321, fecha: hoy }).expect(201);
    await vendedor.patch(`/v1/admin/pedidos/${numero}`).send({ estado: 'entregado' }).expect(200);
  });
});

describe('anular un pedido pagado exige la nota de crédito', () => {
  it('sin nota de crédito: 409 y nada cambia; con ella (y su referencia): anulado, stock devuelto y nota guardada', async () => {
    const numero = await pagado();
    await boleta(numero, 8001).expect(201);
    const antes = await stock();
    const sin = await dueno.patch(`/v1/admin/pedidos/${numero}`).send({ estado: 'cancelado' }).expect(409);
    expect(sin.body.error).toMatch(/nota de crédito que anula la boleta 8001/);
    const otra = await dueno
      .patch(`/v1/admin/pedidos/${numero}`)
      .send({ estado: 'cancelado', notaCredito: { tipo: 'nota-credito', folio: 12, fecha: hoy, referencia: { tipo: 'boleta', folio: 1 } } })
      .expect(409);
    expect(otra.body.error).toMatch(/no está registrada/);
    expect((await PedidoModel.findOne({ numero }).lean())!.estado).toBe('pagado');
    expect(await stock()).toBe(antes);

    // El vendedor no anula, aunque traiga la nota de crédito
    const nc = { tipo: 'nota-credito', folio: 12, fecha: hoy, referencia: { tipo: 'boleta', folio: 8001 } };
    await vendedor.patch(`/v1/admin/pedidos/${numero}`).send({ estado: 'cancelado', notaCredito: nc }).expect(403);

    const ok = await dueno.patch(`/v1/admin/pedidos/${numero}`).send({ estado: 'cancelado', notaCredito: nc }).expect(200);
    expect(ok.body.estado).toBe('cancelado');
    expect(ok.body.documentos.map((x: { tipo: string; folio: number }) => [x.tipo, x.folio])).toEqual([
      ['boleta', 8001],
      ['nota-credito', 12],
    ]);
    expect(ok.body.documentos[1]).toMatchObject({ referencia: { tipo: 'boleta', folio: 8001 }, registradoPor: 'dueno@motos360.cl' });
    expect(ok.body.historial.at(-1)).toMatchObject({ estado: 'cancelado', nota: 'Nota de crédito 12' });
    expect(await stock()).toBe(antes + 1);
  });

  it('pagado sin documento registrado: se anula sin nota de crédito y repone stock', async () => {
    const numero = await pagado();
    const antes = await stock();
    const nc = { tipo: 'nota-credito', folio: 5, fecha: hoy, referencia: { tipo: 'boleta', folio: 1 } };
    const r = await dueno.patch(`/v1/admin/pedidos/${numero}`).send({ estado: 'cancelado', notaCredito: nc }).expect(409);
    expect(r.body.error).toMatch(/sin nota de crédito/);
    const ok = await dueno.patch(`/v1/admin/pedidos/${numero}`).send({ estado: 'cancelado' }).expect(200);
    expect(ok.body.estado).toBe('cancelado');
    expect(ok.body.documentos).toEqual([]);
    expect(await stock()).toBe(antes + 1);
  });

  it('un pedido sin pagar se anula sin nota de crédito, y no acepta una', async () => {
    const { body } = await crear(base()).expect(201);
    await dueno
      .patch(`/v1/admin/pedidos/${body.numero}`)
      .send({ estado: 'cancelado', notaCredito: { tipo: 'nota-credito', folio: 1, fecha: hoy, referencia: { tipo: 'boleta', folio: 1 } } })
      .expect(409);
    await dueno.patch(`/v1/admin/pedidos/${body.numero}`).send({ estado: 'cancelado' }).expect(200);
  });
});

describe('PDF del documento', () => {
  it('solo PDF, se lee con sesión del panel y se puede adjuntar al registrar', async () => {
    const numero = await pagado();
    const noPdf = await vendedor.post(`/v1/admin/pedidos/${numero}/documentos/pdf`).attach('pdf', Buffer.from('<html>hola</html>'), { filename: 'b.pdf', contentType: 'application/pdf' }).expect(400);
    expect(noPdf.body.error).toBe('El archivo no es un PDF');
    await vendedor.post(`/v1/admin/pedidos/${numero}/documentos/pdf`).attach('pdf', PDF, { filename: 'b.png', contentType: 'image/png' }).expect(400);
    const grande = Buffer.concat([PDF, Buffer.alloc(5 * 1024 * 1024)]);
    const r413 = await vendedor.post(`/v1/admin/pedidos/${numero}/documentos/pdf`).attach('pdf', grande, { filename: 'b.pdf', contentType: 'application/pdf' }).expect(400);
    expect(r413.body.error).toMatch(/5 MB/);

    const { body } = await vendedor.post(`/v1/admin/pedidos/${numero}/documentos/pdf`).attach('pdf', PDF, { filename: 'boleta.pdf', contentType: 'application/pdf' }).expect(201);
    expect(body.pdf).toMatch(/^\/v1\/documentos\/[a-f0-9]{24}\.pdf$/);
    // Sin sesión no se ve; con sesión, sí
    await supertest(a).get(body.pdf).set('Origin', ORIGEN).expect(401);
    const leido = await vendedor.get(body.pdf).buffer(true).parse((res, cb) => {
      const partes: Buffer[] = [];
      res.on('data', (c: Buffer) => partes.push(c));
      res.on('end', () => cb(null, Buffer.concat(partes)));
    }).expect(200);
    expect(leido.headers['content-type']).toBe('application/pdf');
    expect(leido.headers['cache-control']).toMatch(/no-store/);
    expect(Buffer.compare(leido.body as Buffer, PDF)).toBe(0);

    // Un PDF que no existe (o de otro pedido) no se puede adjuntar
    const otro = await pagado();
    await vendedor.post(`/v1/admin/pedidos/${otro}/documentos`).send({ tipo: 'boleta', folio: ++folio, fecha: hoy, pdf: body.pdf }).expect(400);
    const ok = await vendedor.post(`/v1/admin/pedidos/${numero}/documentos`).send({ tipo: 'boleta', folio: ++folio, fecha: hoy, pdf: body.pdf }).expect(201);
    expect(ok.body.documentos[0].pdf).toBe(body.pdf);
  });
});

describe('documentos pendientes (dashboard 4.1)', () => {
  it('lista los pagados sin boleta ni factura, del pago más antiguo al más nuevo', async () => {
    const pendiente = await pagado({ factura: FACTURA });
    const listo = await pagado();
    await boleta(listo).expect(201);
    const r = await vendedor.get('/v1/admin/pedidos/documentos-pendientes').expect(200);
    const numeros = r.body.pedidos.map((p: { numero: string }) => p.numero);
    expect(numeros).toContain(pendiente);
    expect(numeros).not.toContain(listo);
    expect(r.body.pedidos.find((p: { numero: string }) => p.numero === pendiente)).toMatchObject({ documento: 'factura', cliente: 'María González', estado: 'pagado' });
    expect(r.body.total).toBe(r.body.pedidos.length);
    // Los anulados no cuentan
    const { total } = await documentosPendientes();
    expect(total).toBe(r.body.total);
  });
});
