/**
 * Matriz de casos de Mercado Pago (tarea 3.1b). Los números son los de docs/MERCADOPAGO.md.
 * Mercado Pago es un servidor falso: se ejercitan la firma, la consulta del pago y las rutas reales.
 * Los casos 1, 2, 7, 14 y 15 también se prueban en pedidos.test.ts y webhook-secreto.test.ts.
 */
import supertest from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { ProductoModel } from '../src/modules/catalogo/producto.model';
import { PedidoModel } from '../src/modules/pedidos/pedido.model';
import { aplicarPago, liberarVencidos } from '../src/modules/pedidos/pedidos.service';
import { conRol } from './ayuda';
import { crearEscenario, type Escenario } from './mercadopago-falso';

const P = 'motor-baterias-02';
const DESPACHO = { tipo: 'despacho' as const, direccion: 'Av. Siempre Viva 742', comuna: 'Ñuñoa', region: 'Metropolitana de Santiago' as const };
let e: Escenario;

const stock = async () => (await ProductoModel.findOne({ slug: P }).lean())!.stock;
const leer = async (numero: string) => (await PedidoModel.findOne({ numero }).lean())!;
const vencer = async (numero: string) => {
  await PedidoModel.updateOne({ numero }, { $set: { venceEn: new Date(Date.now() - 1000) } });
  await liberarVencidos();
};

beforeAll(async () => {
  e = await crearEscenario();
});
beforeEach(async () => {
  await e.reiniciar();
  await ProductoModel.updateOne({ slug: P }, { $set: { stock: 100 } });
});
afterAll(() => e.cerrar());

/** Regla de la matriz: un pedido pagado tiene su stock descontado y no vence. */
async function pagadoConStock(numero: string, idPago: string, stockEsperado: number) {
  const d = await leer(numero);
  expect(d).toMatchObject({ estado: 'pagado', stockDevuelto: false, pago: { estado: 'approved', idPago } });
  expect(d.venceEn).toBeUndefined();
  expect(d.historial.filter((h) => h.estado === 'pagado' && h.nota === `Pago ${idPago}`)).toHaveLength(1);
  expect(await stock()).toBe(stockEsperado);
}

describe('pagar', () => {
  it('casos 1 y 3: rechazado y después aprobado en otro intento', async () => {
    const { numero, total } = await e.crear();
    const malo = e.pago(numero, total, { status: 'rejected' });
    await e.avisar(malo).expect(200);
    expect(await leer(numero)).toMatchObject({ estado: 'pendiente-pago', pago: { estado: 'rejected', idPago: malo } });
    expect(await stock()).toBe(99);

    const bueno = e.pago(numero, total);
    await e.avisar(bueno).expect(200);
    await pagadoConStock(numero, bueno, 99);
    expect(await e.correosDePago(numero)).toBe(2); // cliente y tienda
  });

  it.each(['pending', 'in_process'])('caso 4: %s y después aprobado (el mismo pago)', async (status) => {
    const { numero, total } = await e.crear();
    const id = e.pago(numero, total, { status });
    await e.avisar(id).expect(200);
    expect(await leer(numero)).toMatchObject({ estado: 'pendiente-pago', pago: { estado: status } });
    expect(await e.correosDePago(numero)).toBe(0);

    e.cambiarPago(id, { status: 'approved' });
    await e.avisar(id).expect(200);
    await pagadoConStock(numero, id, 99);
  });

  it('caso 5: el mismo aviso varias veces a la vez, junto con la vuelta del cliente', async () => {
    const { numero, total, token } = await e.crear();
    const id = e.pago(numero, total);
    const rs = await Promise.all([...Array.from({ length: 6 }, () => e.avisar(id)), e.verificar(numero, token, id)]);
    expect(rs.map((r) => r.status)).toEqual(Array(7).fill(200));
    await pagadoConStock(numero, id, 99);
    expect(await e.correosDePago(numero)).toBe(2);
  });

  it('caso 6: un rechazo atrasado no toca un pedido pagado', async () => {
    const { numero, total } = await e.crear();
    const malo = e.pago(numero, total, { status: 'rejected' });
    const bueno = e.pago(numero, total);
    await e.avisar(bueno).expect(200);
    await e.avisar(malo).expect(200);
    await pagadoConStock(numero, bueno, 99);
  });

  it('caso 6: si el rechazo y el aprobado llegan a la vez, gana el aprobado', async () => {
    for (let i = 0; i < 15; i++) {
      const { numero, total } = await e.crear();
      const base = { numero, monto: total, moneda: 'CLP' };
      await Promise.all([
        aplicarPago({ ...base, idPago: `malo-${i}`, estado: 'rejected' }),
        aplicarPago({ ...base, idPago: `bueno-${i}`, estado: 'approved' }),
        aplicarPago({ ...base, idPago: `malo2-${i}`, estado: 'rejected' }),
      ]);
      expect(await leer(numero)).toMatchObject({ estado: 'pagado', pago: { estado: 'approved', idPago: `bueno-${i}` } });
    }
  });
});

describe('pago tardío', () => {
  it('caso 8: la reserva venció mientras pagaba y el aviso no llegó; la vuelta a la tienda lo confirma', async () => {
    const { numero, total, token } = await e.crear();
    await vencer(numero);
    expect(await stock()).toBe(100);
    const id = e.pago(numero, total);
    const r = await e.verificar(numero, token, id).expect(200);
    expect(r.body.estado).toBe('pagado');
    await pagadoConStock(numero, id, 99);
  });

  it('caso 9: el aviso llega después de vencer y todavía hay stock', async () => {
    const { numero, total } = await e.crear();
    await vencer(numero);
    const id = e.pago(numero, total);
    await e.avisar(id).expect(200);
    await pagadoConStock(numero, id, 99);
    await e.avisar(id).expect(200);
    expect(await stock()).toBe(99);
  });

  it('caso 10: sin stock queda pagado y marcado para revisar, y anularlo no inventa stock', async () => {
    const { numero, total } = await e.crear();
    await vencer(numero);
    await ProductoModel.updateOne({ slug: P }, { $set: { stock: 0 } });
    await e.avisar(e.pago(numero, total)).expect(200);
    const d = await leer(numero);
    expect(d).toMatchObject({ estado: 'pagado', stockDevuelto: true });
    expect(d.nota).toMatch(/ya no queda stock.*revisar/);
    expect(await stock()).toBe(0);

    const dueno = await conRol('dueno', e.app);
    await dueno.patch(`/v1/admin/pedidos/${numero}`).send({ estado: 'cancelado' }).expect(200);
    expect(await stock()).toBe(0);
  });
});

describe('el pago entra mientras alguien edita el pedido en el panel', () => {
  it('anular un pedido que se acaba de pagar no pisa el pago ni devuelve el stock', async () => {
    const { numero, total } = await e.crear();
    const dueno = await conRol('dueno', e.app);
    const id = e.pago(numero, total);
    // El pago se confirma justo entre que el panel lee el pedido y lo guarda
    const guardar = PedidoModel.prototype.save;
    const espia = vi.spyOn(PedidoModel.prototype, 'save').mockImplementationOnce(async function (this: InstanceType<typeof PedidoModel>) {
      await e.avisar(id).expect(200);
      return guardar.call(this);
    });
    try {
      const r = await dueno.patch(`/v1/admin/pedidos/${numero}`).send({ estado: 'cancelado' }).expect(409);
      expect(r.body.error).toMatch(/cambió mientras lo editabas/);
      expect(espia).toHaveBeenCalled();
    } finally {
      espia.mockRestore();
    }
    await pagadoConStock(numero, id, 99);
  });
});

describe('pagos que no corresponden', () => {
  it.each([
    ['otro monto', { transaction_amount: 1000 }],
    ['otra moneda', { currency_id: 'USD' }],
  ])('caso 11: aprobado por %s no deja el pedido pagado, y la nota no se repite', async (_n, extra) => {
    const { numero, total } = await e.crear();
    const id = e.pago(numero, total, extra);
    await e.avisar(id).expect(200);
    await e.avisar(id).expect(200);
    const d = await leer(numero);
    expect(d.estado).toBe('pendiente-pago');
    expect(d.nota).toMatch(/no coincide con el total/);
    expect(d.historial.filter((h) => /no coincide/.test(h.nota ?? ''))).toHaveLength(1);
  });

  it('caso 12: un segundo pago aprobado se avisa en el pedido una sola vez, sin perder la nota de la tienda', async () => {
    const { numero, total } = await e.crear();
    const uno = e.pago(numero, total);
    const dos = e.pago(numero, total);
    await e.avisar(uno).expect(200);
    await PedidoModel.updateOne({ numero }, { $set: { nota: 'Llamar antes de entregar' } });
    await e.avisar(dos).expect(200);
    await e.avisar(dos).expect(200);
    await pagadoConStock(numero, uno, 99);
    const d = await leer(numero);
    expect(d.nota).toContain(`segundo pago aprobado (${dos})`);
    expect(d.nota).toContain('Llamar antes de entregar');
    expect(d.historial.filter((h) => /segundo pago/.test(h.nota ?? ''))).toHaveLength(1);
    expect(await e.correosDePago(numero)).toBe(2);
  });

  it('caso 13: un pedido por cotizar no se paga', async () => {
    const { numero, total, token, urlPago } = await e.crear({ despacho: DESPACHO });
    expect(urlPago).toBeNull();
    const id = e.pago(numero, total);
    await e.avisar(id).expect(200);
    await e.verificar(numero, token, id).expect(200);
    expect((await leer(numero)).estado).toBe('por-cotizar');
  });
});

describe('avisos y fallas de Mercado Pago', () => {
  it('caso 15: con firma mala no se consulta el pago', async () => {
    const { numero, total } = await e.crear();
    const id = e.pago(numero, total);
    const antes = e.consultas();
    await e.avisar(id, 'otra-clave').expect(401);
    expect(e.consultas()).toBe(antes);
    expect((await leer(numero)).estado).toBe('pendiente-pago');
  });

  it('caso 16: si Mercado Pago no responde se pide reintento, y el reintento deja el pedido pagado', async () => {
    const { numero, total } = await e.crear();
    const id = e.pago(numero, total);
    e.fallar(true);
    await e.avisar(id).expect(500);
    expect((await leer(numero)).estado).toBe('pendiente-pago');
    e.fallar(false);
    await e.avisar(id).expect(200);
    await pagadoConStock(numero, id, 99);
  });

  it('caso 17: un pedido que no existe u otro tema no tienen efecto', async () => {
    await e.avisar(e.pago('P-0000-9999', 1000)).expect(200);
    const antes = e.consultas();
    const r = await supertest(e.app).post('/v1/pagos/mercadopago/aviso?topic=merchant_order&id=123').send({}).expect(200);
    expect(r.body.ignorado).toBe(true);
    expect(e.consultas()).toBe(antes);
  });

  it('caso 18: si no se puede crear el cobro, el pedido se anula y el stock vuelve', async () => {
    e.fallar(true);
    await e.pedir().expect(502);
    expect(await stock()).toBe(100);
    const d = (await PedidoModel.findOne().sort({ creadoEn: -1, numero: -1 }).lean())!;
    expect(d).toMatchObject({ estado: 'cancelado', stockDevuelto: true });
  });
});
