/**
 * Contrato del checkout mixto (3.4) y del documento tributario manual (3.5A) en packages/shared y en
 * el modelo del pedido:
 * - estado `por-cotizar` con su reserva (horasParaCotizar, máximo 72 h) y permiso `pedidos.cotizar`;
 * - entrega retiro/despacho, "envío por pagar en destino" y factura en el pedido nuevo;
 * - cotización, nota de crédito al anular y documento pendiente;
 * - el modelo lee los pedidos de antes sin migración y guarda los campos nuevos.
 */
import { describe, expect, it } from 'vitest';
import {
  ESTADOS_PEDIDO,
  MAX_HORAS_COTIZAR,
  MAX_HORAS_RESERVA,
  NOMBRE_ESTADO_PEDIDO,
  PERMISOS_POR_ROL,
  RESERVA_POR_ESTADO,
  SIGUIENTES_ESTADOS,
  cambioPedidoSchema,
  costoDespacho,
  cotizacionSchema,
  documentoPendiente,
  estadosConReserva,
  horasDeReserva,
  nuevoPedidoSchema,
  sitioSchema,
  tienePermiso,
  vencimientoReserva,
} from '@motos360/shared';
import sitioInicial from '../src/seed/datos/sitio.json';
import { PedidoModel } from '../src/modules/pedidos/pedido.model';

function errores(r: { success: boolean; error?: { issues: { path: PropertyKey[]; message: string }[] } }) {
  expect(r.success).toBe(false);
  return Object.fromEntries((r.error?.issues ?? []).map((i) => [i.path.join('.'), i.message]));
}

const base = {
  items: [{ productoId: 'p1', cantidad: 1 }],
  cliente: { nombre: 'María González', email: 'maria@correo.cl', telefono: '+56 9 1234 5678' },
  aceptaTerminos: true as const,
};
const direccion = { direccion: 'Av. Siempre Viva 742', comuna: 'Temuco', region: 'La Araucanía' as const };
const factura = {
  rut: '76.354.771-k',
  razonSocial: 'Repuestos del Sur SpA',
  giro: 'Venta de repuestos de motos',
  direccion: 'Av. Matta 1234',
  comuna: 'Santiago',
  region: 'Metropolitana de Santiago' as const,
};

describe('estado por-cotizar y su reserva', () => {
  it('existe, tiene nombre y solo se puede anular desde el panel (la cotización tiene su propia acción)', () => {
    expect(ESTADOS_PEDIDO).toContain('por-cotizar');
    expect(NOMBRE_ESTADO_PEDIDO['por-cotizar']).toBeTruthy();
    expect(SIGUIENTES_ESTADOS['por-cotizar']).toEqual(['cancelado']);
  });

  it('reserva stock con su propio plazo y motivo', () => {
    expect(RESERVA_POR_ESTADO['por-cotizar']).toEqual({ plazo: 'horasParaCotizar', motivo: 'Venció sin cotizar' });
    expect(estadosConReserva()).toEqual(expect.arrayContaining(['por-cotizar', 'pendiente-pago']));
    expect(horasDeReserva('por-cotizar', { horasParaCotizar: 24, horasParaPagar: 2 })).toBe(24);
    // El plazo para cotizar llega hasta 72 h; el de pagar sigue con tope 24 h
    expect(horasDeReserva('por-cotizar', { horasParaCotizar: 500 })).toBe(MAX_HORAS_COTIZAR);
    expect(horasDeReserva('pendiente-pago', { horasParaPagar: 500 })).toBe(MAX_HORAS_RESERVA);
    expect(horasDeReserva('por-cotizar', {})).toBe(1);
    const desde = new Date('2026-12-20T12:00:00Z');
    expect(vencimientoReserva('por-cotizar', { horasParaCotizar: 48 }, desde)?.toISOString()).toBe('2026-12-22T12:00:00.000Z');
  });

  it('el contenido guardado antes de la 3.4 recibe horasParaCotizar 24 y el envío por pagar en destino apagado', () => {
    const { horasParaCotizar: _h, envioPorPagarEnDestino: _e, ...tiendaAntigua } = sitioInicial.tienda;
    const r = sitioSchema.parse({ ...sitioInicial, tienda: tiendaAntigua });
    expect(r.tienda.horasParaCotizar).toBe(24);
    expect(r.tienda.envioPorPagarEnDestino).toBe(false);
    const { tienda: _t, ...sinTienda } = sitioInicial as Record<string, unknown>;
    expect(sitioSchema.parse(sinTienda).tienda).toMatchObject({ horasParaCotizar: 24, envioPorPagarEnDestino: false });
  });

  it(`horasParaCotizar va de 1 a ${MAX_HORAS_COTIZAR}`, () => {
    const con = (h: number) => sitioSchema.safeParse({ ...sitioInicial, tienda: { ...sitioInicial.tienda, horasParaCotizar: h } });
    expect(con(72).success).toBe(true);
    expect(con(1).success).toBe(true);
    expect(errores(con(73))['tienda.horasParaCotizar']).toBe('Máximo 72 horas');
    expect(con(0).success).toBe(false);
  });
});

describe('permiso pedidos.cotizar', () => {
  it('lo tienen el dueño y el vendedor', () => {
    expect(tienePermiso('dueno', 'pedidos.cotizar')).toBe(true);
    expect(tienePermiso('vendedor', 'pedidos.cotizar')).toBe(true);
    expect(PERMISOS_POR_ROL.vendedor).not.toContain('pedidos.anular');
  });
});

describe('pedido nuevo: entrega, envío por pagar en destino y factura', () => {
  it('retiro sin dirección', () => {
    expect(nuevoPedidoSchema.safeParse({ ...base, despacho: { tipo: 'retiro' } }).success).toBe(true);
  });

  it('despacho exige dirección, comuna y región (también la RM)', () => {
    expect(nuevoPedidoSchema.safeParse({ ...base, despacho: { tipo: 'despacho', ...direccion } }).success).toBe(true);
    expect(nuevoPedidoSchema.safeParse({ ...base, despacho: { tipo: 'despacho', ...direccion, region: 'Metropolitana de Santiago' } }).success).toBe(true);
    const e = errores(nuevoPedidoSchema.safeParse({ ...base, despacho: { tipo: 'despacho' } }));
    expect(e).toMatchObject({ 'despacho.direccion': 'Escribe la dirección de entrega', 'despacho.comuna': 'Escribe la comuna', 'despacho.region': 'Elige la región' });
  });

  it('sigue aceptando rm y regiones (tiendas con la versión anterior en caché)', () => {
    expect(nuevoPedidoSchema.safeParse({ ...base, despacho: { tipo: 'rm', direccion: 'Av. Siempre Viva 742', comuna: 'Ñuñoa' } }).success).toBe(true);
    expect(nuevoPedidoSchema.safeParse({ ...base, despacho: { tipo: 'regiones', ...direccion } }).success).toBe(true);
  });

  it('el envío por pagar en destino es solo para despacho', () => {
    expect(nuevoPedidoSchema.safeParse({ ...base, despacho: { tipo: 'despacho', ...direccion, porPagarEnDestino: true } }).success).toBe(true);
    expect(errores(nuevoPedidoSchema.safeParse({ ...base, despacho: { tipo: 'retiro', porPagarEnDestino: true } }))['despacho.porPagarEnDestino']).toBeTruthy();
  });

  it('"Necesito factura": datos validados con el RUT normalizado', () => {
    const r = nuevoPedidoSchema.parse({ ...base, despacho: { tipo: 'retiro' }, factura });
    expect(r.factura).toMatchObject({ rut: '76354771-K', razonSocial: 'Repuestos del Sur SpA' });
  });

  it('factura con RUT inválido o incompleta se rechaza con mensajes por campo', () => {
    const e = errores(nuevoPedidoSchema.safeParse({ ...base, despacho: { tipo: 'retiro' }, factura: { ...factura, rut: '76.354.771-1', giro: '' } }));
    expect(e['factura.rut']).toMatch(/dígito verificador/);
    expect(e['factura.giro']).toBe('Escribe el giro de la empresa');
  });

  it('el despacho cotizado no tiene tarifa fija (cuesta 0 hasta que se cotiza)', () => {
    expect(costoDespacho('despacho', 100_000, { costoRM: 3990, costoRegiones: 5000, regionesPorPagar: false }, 0)).toEqual({ costo: 0, porPagar: false });
  });
});

describe('cotización y cambios del pedido', () => {
  it('cotización: costo entero en pesos, forma de envío y nota opcional', () => {
    expect(cotizacionSchema.parse({ costo: 4990, forma: '  Starken a domicilio ', nota: 'Llega en 3 días hábiles' })).toEqual({ costo: 4990, forma: 'Starken a domicilio', nota: 'Llega en 3 días hábiles' });
    expect(cotizacionSchema.safeParse({ costo: 0, forma: 'Retiro en sucursal Starken' }).success).toBe(true);
    const e = errores(cotizacionSchema.safeParse({ costo: -1, forma: '' }));
    expect(e.costo).toBe('El costo no puede ser negativo');
    expect(e.forma).toMatch(/forma de envío/);
    expect(cotizacionSchema.safeParse({ costo: 4990.5, forma: 'Starken' }).success).toBe(false);
    expect(cotizacionSchema.safeParse({ costo: 4990, forma: 'Starken', por: 'alguien' }).success).toBe(false);
  });

  it('la nota de crédito va solo al anular y tiene que ser nota de crédito con su referencia', () => {
    const nc = { tipo: 'nota-credito', folio: 55, fecha: '2026-12-20', referencia: { tipo: 'boleta', folio: 1234 } };
    expect(cambioPedidoSchema.safeParse({ estado: 'cancelado', notaCredito: nc }).success).toBe(true);
    expect(errores(cambioPedidoSchema.safeParse({ estado: 'preparando', notaCredito: nc })).notaCredito).toMatch(/al anular/);
    expect(errores(cambioPedidoSchema.safeParse({ estado: 'cancelado', notaCredito: { tipo: 'boleta', folio: 1, fecha: '2026-12-20' } }))['notaCredito.tipo']).toMatch(/nota de crédito/);
    expect(errores(cambioPedidoSchema.safeParse({ estado: 'cancelado', notaCredito: { tipo: 'nota-credito', folio: 1, fecha: '2026-12-20' } }))['notaCredito.referencia']).toBeTruthy();
  });

  it('documento pendiente: boleta, o factura si la pidió, solo con el pago aprobado y sin documento', () => {
    const pagado = { estado: 'pagado' as const, pago: { estado: 'approved' } };
    expect(documentoPendiente(pagado)).toBe('boleta');
    expect(documentoPendiente({ ...pagado, factura: { rut: '76354771-K' } })).toBe('factura');
    expect(documentoPendiente({ ...pagado, documentos: [{ tipo: 'boleta' }] })).toBeNull();
    expect(documentoPendiente({ ...pagado, documentos: [{ tipo: 'nota-credito' }] })).toBe('boleta');
    expect(documentoPendiente({ estado: 'pendiente-pago', pago: { estado: 'pendiente' } })).toBeNull();
    expect(documentoPendiente({ estado: 'cancelado', pago: { estado: 'approved' } })).toBeNull();
  });
});

describe('modelo del pedido', () => {
  const doc = (extra: Record<string, unknown> = {}): Record<string, unknown> => ({
    numero: `P-2612-${String(Math.floor(Math.random() * 900000) + 100000)}`,
    token: 'x'.repeat(32),
    lineas: [{ productoId: 'p1', nombre: 'Producto', imagen: '', precioUnitario: 1000, cantidad: 1 }],
    subtotal: 1000,
    total: 1000,
    cliente: { nombre: 'María', email: 'maria@correo.cl', telefono: '+56 9 1234 5678' },
    despacho: { tipo: 'rm', direccion: 'Calle 1 123', comuna: 'Ñuñoa' },
    historial: [],
    ...extra,
  });

  it('lee un pedido de antes de la 3.4 sin los campos nuevos (sin migración)', async () => {
    const { insertedId } = await PedidoModel.collection.insertOne({ ...doc(), estado: 'pagado', pago: { metodo: 'mercadopago', estado: 'approved' }, stockDevuelto: false, creadoEn: new Date(), actualizadoEn: new Date() });
    const d = (await PedidoModel.findById(insertedId))!;
    expect(d.documentos).toEqual([]);
    expect(d.cotizacion).toBeUndefined();
    expect(d.factura).toBeUndefined();
    expect(d.despacho.tipo).toBe('rm');
    await d.validate();
    expect(documentoPendiente(d)).toBe('boleta');
  });

  it('guarda el estado por-cotizar, la cotización, la factura y los documentos', async () => {
    const en = new Date();
    const d = await PedidoModel.create(
      doc({
        estado: 'por-cotizar',
        despacho: { tipo: 'despacho', ...direccion },
        cotizacion: { costo: 4990, forma: 'Starken a domicilio', nota: '3 días', por: 'vendedor@motos360.cl', en },
        factura: { ...factura, rut: '76354771-K' },
        documentos: [
          { tipo: 'factura', folio: 123, fecha: '2026-12-20', registradoPor: 'dueno@motos360.cl', registradoEn: en },
          { tipo: 'nota-credito', folio: 9, fecha: '2026-12-21', referencia: { tipo: 'factura', folio: 123 }, registradoPor: 'dueno@motos360.cl', registradoEn: en },
        ],
      }),
    );
    const leido = (await PedidoModel.findById(d._id).lean())!;
    expect(leido.estado).toBe('por-cotizar');
    expect(leido.cotizacion).toMatchObject({ costo: 4990, forma: 'Starken a domicilio', por: 'vendedor@motos360.cl' });
    expect(leido.factura).toMatchObject({ rut: '76354771-K', region: 'Metropolitana de Santiago' });
    expect(leido.documentos.map((x) => [x.tipo, x.folio, x.referencia?.folio])).toEqual([
      ['factura', 123, undefined],
      ['nota-credito', 9, 123],
    ]);
  });

  it('rechaza un tipo de documento o un estado desconocido', async () => {
    await expect(PedidoModel.create(doc({ estado: 'inventado' }))).rejects.toThrow();
    await expect(PedidoModel.create(doc({ documentos: [{ tipo: 'guia', folio: 1, fecha: '2026-12-20', registradoPor: 'x', registradoEn: new Date() }] }))).rejects.toThrow();
  });
});
