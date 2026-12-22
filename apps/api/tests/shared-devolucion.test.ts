/**
 * Contrato de "Devolución pendiente" (decisión del dueño, 20-dic-2026): un pedido pagado y anulado queda
 * con la devolución pendiente hasta que el dueño registra en el panel el monto y la fecha en que devolvió
 * el dinero en Mercado Pago. Aquí: el esquema en packages/shared, la regla, el modelo y la vista del panel.
 */
import { describe, expect, it } from 'vitest';
import { REVERSAS_SIN_DINERO, SITUACIONES_REVERSA, devolucionPendiente, pagoRevertido, registroDevolucionSchema, siguientesEstados, type EstadoPedido, type SituacionReversa } from '@motos360/shared';
import { PedidoModel } from '../src/modules/pedidos/pedido.model';
import { aAdmin } from '../src/modules/pedidos/pedidos.service';

describe('registroDevolucionSchema', () => {
  it('acepta monto entero, fecha AAAA-MM-DD y nota opcional', () => {
    expect(registroDevolucionSchema.parse({ monto: 25990, fecha: '2026-12-20' })).toEqual({ monto: 25990, fecha: '2026-12-20' });
    expect(registroDevolucionSchema.parse({ monto: 1, fecha: '2026-12-20', nota: '  Devuelto en MP  ' }).nota).toBe('Devuelto en MP');
  });

  it('rechaza montos no enteros o en cero, fechas imposibles y campos de más', () => {
    expect(registroDevolucionSchema.safeParse({ monto: 0, fecha: '2026-12-20' }).success).toBe(false);
    expect(registroDevolucionSchema.safeParse({ monto: 10.5, fecha: '2026-12-20' }).success).toBe(false);
    expect(registroDevolucionSchema.safeParse({ monto: 100, fecha: '2026-02-30' }).success).toBe(false);
    expect(registroDevolucionSchema.safeParse({ monto: 100, fecha: '20-12-2026' }).success).toBe(false);
    expect(registroDevolucionSchema.safeParse({ monto: 100, fecha: '2026-12-20', registradoPor: 'x' }).success).toBe(false);
  });
});

describe('devolucionPendiente', () => {
  const pagado = { pago: { estado: 'approved' } };
  it('solo si está pagado, anulado y sin devolución registrada', () => {
    expect(devolucionPendiente({ estado: 'cancelado', ...pagado })).toBe(true);
    expect(devolucionPendiente({ estado: 'cancelado', ...pagado, devolucion: { monto: 1 } })).toBe(false);
    expect(devolucionPendiente({ estado: 'pagado', ...pagado })).toBe(false);
    expect(devolucionPendiente({ estado: 'cancelado', pago: { estado: 'pending' } })).toBe(false);
  });
});

describe('modelo y vista del panel', () => {
  const doc = (extra: Record<string, unknown> = {}): Record<string, unknown> => ({
    numero: `P-2612-${String(Math.floor(Math.random() * 900000) + 100000)}`,
    token: 'x'.repeat(32),
    lineas: [{ productoId: 'p1', nombre: 'Producto', imagen: '', precioUnitario: 1000, cantidad: 1 }],
    subtotal: 1000,
    total: 1000,
    cliente: { nombre: 'María', email: 'maria@correo.cl', telefono: '+56 9 1234 5678' },
    despacho: { tipo: 'retiro' },
    estado: 'cancelado',
    pago: { metodo: 'mercadopago', estado: 'approved' },
    historial: [],
    ...extra,
  });

  it('un pagado y anulado sin devolución se ve como pendiente; los pedidos de antes se leen sin migración', async () => {
    const d = await PedidoModel.create(doc());
    expect(d.devolucion).toBeUndefined();
    const a = aAdmin(d);
    expect(a.devolucionPendiente).toBe(true);
    expect(a.devolucion).toBeUndefined();
  });

  it('guarda la devolución y deja de estar pendiente', async () => {
    const en = new Date();
    const d = await PedidoModel.create(doc({ devolucion: { monto: 1000, fecha: '2026-12-20', nota: 'MP', registradoPor: 'dueno@motos360.cl', registradoEn: en } }));
    const leido = (await PedidoModel.findById(d._id))!;
    const a = aAdmin(leido);
    expect(a.devolucionPendiente).toBeUndefined();
    expect(a.devolucion).toEqual({ monto: 1000, fecha: '2026-12-20', nota: 'MP', registradoPor: 'dueno@motos360.cl', registradoEn: en.toISOString() });
  });
});

describe('reversas del pago (3.1c)', () => {
  const pagoCon = (situacion: SituacionReversa) => ({ estado: 'approved', reversa: { situacion } });

  it('sin el dinero en la tienda no queda devolución pendiente; en los demás casos, sí', () => {
    const pendiente = (s: SituacionReversa) => devolucionPendiente({ estado: 'cancelado', pago: pagoCon(s) });
    expect(SITUACIONES_REVERSA.filter((s) => !pendiente(s))).toEqual([...REVERSAS_SIN_DINERO]);
    expect(pagoRevertido({ pago: {} })).toBe(false);
  });

  it('sin el dinero solo se puede anular, salvo un despacho que ya salió', () => {
    const de = (estado: EstadoPedido, tipo: 'retiro' | 'despacho', s: SituacionReversa = 'contracargo') => siguientesEstados({ estado, despacho: { tipo }, pago: pagoCon(s) });
    expect(de('pagado', 'despacho')).toEqual(['cancelado']);
    expect(de('despachado', 'retiro')).toEqual(['cancelado']);
    expect(de('despachado', 'despacho')).toEqual(['entregado']);
    expect(de('entregado', 'retiro')).toEqual([]);
    expect(de('despachado', 'retiro', 'resuelta')).toEqual(['entregado']);
  });
});
