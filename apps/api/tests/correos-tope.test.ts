/**
 * Hallazgo M5 (tarea 6.1): crear pedidos no sirve para mandar correos de la tienda a cualquier
 * dirección con texto controlado.
 * - Tope de correos automáticos (al crear el pedido o al vencer) por destinatario en 24 horas.
 * - Los correos que salen por una acción del panel (la cotización del despacho) no cuentan ni se frenan.
 * - El correo automático no lleva texto libre del cliente: nombre solo si parece un nombre, sin dirección.
 */
import { randomBytes } from 'node:crypto';
import mongoose from 'mongoose';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { Cartero, Correo } from '../src/lib/correo';
import { crearAvisosPedido } from '../src/modules/correos/avisos-pedidos';
import { primerNombre, saludoCliente } from '../src/modules/correos/diseno';
import { armar } from '../src/modules/correos/registro';
import { datosTienda } from '../src/modules/correos/tienda';
import { EnvioCorreoModel, MAX_CORREOS_AUTOMATICOS, puedeRecibirAutomatico } from '../src/modules/correos/tope-destinatario';
import { PedidoModel, type PedidoDoc } from '../src/modules/pedidos/pedido.model';
import { cargarCatalogoInicial, SITIO_SEMILLA } from '../src/seed/seed';
import { PLANTILLAS } from '../src/modules/correos/registro';

const correos: Correo[] = [];
const cartero: Cartero = { activo: true, enviar: async (c) => void correos.push(c) };
const esperar = (ms = 200) => new Promise((r) => setTimeout(r, ms));
const avisos = () => crearAvisosPedido({ cartero, tienda: () => 'https://motos360.cl', avisarA: [] });
const TIENDA = datosTienda(SITIO_SEMILLA);

let n = 0;
async function pedido(email: string, extra: Record<string, unknown> = {}): Promise<PedidoDoc> {
  n += 1;
  return PedidoModel.create({
    numero: `P-2612-${String(7000 + n)}`,
    token: randomBytes(24).toString('base64url'),
    estado: 'pendiente-pago',
    lineas: [{ productoId: 'x', nombre: 'Batería', imagen: '', precioUnitario: 34000, cantidad: 1 }],
    subtotal: 34000,
    costoDespacho: 0,
    total: 34000,
    cliente: { nombre: 'María González', email, telefono: '+56 9 1234 5678' },
    despacho: { tipo: 'despacho', direccion: 'Av. Siempre Viva 742', comuna: 'Ñuñoa', region: 'Metropolitana de Santiago' },
    pago: { metodo: 'mercadopago', estado: 'pendiente' },
    historial: [{ estado: 'pendiente-pago', en: new Date(), por: 'cliente' }],
    stockDevuelto: true,
    ...extra,
  });
}

describe('tope de correos automáticos por destinatario', () => {
  beforeAll(async () => {
    await cargarCatalogoInicial();
  });
  beforeEach(async () => {
    await esperar();
    correos.length = 0;
  });

  it(`al crear pedidos, una misma dirección recibe como mucho ${MAX_CORREOS_AUTOMATICOS} correos en 24 horas`, async () => {
    for (let i = 0; i < MAX_CORREOS_AUTOMATICOS + 3; i++) {
      avisos().creado(await pedido('victima@correo.cl'));
      await esperar(50);
    }
    await esperar();
    expect(correos.filter((c) => c.para[0] === 'victima@correo.cl')).toHaveLength(MAX_CORREOS_AUTOMATICOS);
    // Otra dirección no se ve afectada (y el correo no distingue mayúsculas)
    avisos().creado(await pedido('otra@correo.cl'));
    await esperar();
    expect(correos.filter((c) => c.para[0] === 'otra@correo.cl')).toHaveLength(1);
    expect(await puedeRecibirAutomatico('VICTIMA@correo.cl ')).toBe(false);
  });

  it('el anulado por vencer cuenta para el tope; los cambios desde el panel no', async () => {
    for (let i = 0; i < MAX_CORREOS_AUTOMATICOS; i++) await puedeRecibirAutomatico('llena@correo.cl');
    const vencido = await pedido('llena@correo.cl', {
      estado: 'cancelado',
      historial: [{ estado: 'pendiente-pago', en: new Date(), por: 'cliente' }, { estado: 'cancelado', en: new Date(), por: 'sistema', nota: 'Venció sin pago' }],
    });
    avisos().cambio(vencido);
    await esperar();
    expect(correos).toHaveLength(0);
    // La tienda cotiza el despacho: el correo con el total sale igual aunque la dirección esté en el tope
    const cotizado = await pedido('llena@correo.cl', {
      costoDespacho: 4990,
      total: 38990,
      cotizacion: { costo: 4990, forma: 'Starken', por: 'dueno@motos360.cl', en: new Date() },
      historial: [{ estado: 'por-cotizar', en: new Date(), por: 'cliente' }, { estado: 'pendiente-pago', en: new Date(), por: 'dueno@motos360.cl' }],
    });
    avisos().cambio(cotizado);
    await esperar();
    expect(correos).toHaveLength(1);
    expect(correos[0].asunto).toMatch(/cotización de despacho está lista/);
  });

  it('guarda un hash del correo (no el correo) con índice TTL', async () => {
    const docs = await EnvioCorreoModel.find().lean();
    expect(docs.length).toBeGreaterThan(0);
    expect(JSON.stringify(docs)).not.toContain('victima');
    const indices = await mongoose.connection.collection('envios_correo').indexes();
    expect(indices.find((i) => i.key.expira === 1)?.expireAfterSeconds).toBe(0);
  });
});

describe('sin texto libre del cliente en los correos automáticos', () => {
  it('el saludo solo usa el nombre si parece un nombre', () => {
    expect(saludoCliente('María José González')).toBe('Hola María,');
    expect(saludoCliente("D'Angelo Pérez")).toBe("Hola D'Angelo,");
    for (const malo of ['www.pago-urgente.cl Pérez', 'https://ejemplo.cl/x', 'Juan/Pedro', 'pago.cl', 'Ganaste!!!', 'a@b.cl', '<b>Hola</b>', 'x'.repeat(40)]) {
      expect(primerNombre(malo), malo).toBe('');
      expect(saludoCliente(malo), malo).toBe('Hola,');
    }
  });

  it('pedido recibido y por cotizar no incluyen la dirección ni el nombre escritos por el cliente', () => {
    const base = PLANTILLAS['pedido-recibido'].ejemplo().pedido;
    const p = {
      ...base,
      cliente: { ...base.cliente, nombre: 'www.banco-falso.cl Ingresa tus datos' },
      despacho: { tipo: 'despacho' as const, direccion: 'Tu cuenta fue suspendida, entra a http://falso.cl', comuna: 'visita falso.cl', region: 'Metropolitana de Santiago' },
    };
    for (const id of ['pedido-recibido', 'pedido-por-cotizar'] as const) {
      const c = armar(id, { pedido: { ...p, estado: id === 'pedido-recibido' ? 'pendiente-pago' : 'por-cotizar' }, enlace: 'https://motos360.cl/pedido/P-1?t=x' }, TIENDA);
      for (const t of [c.texto, c.html, c.asunto]) {
        expect(t, id).not.toMatch(/falso\.cl|banco-falso|suspendida/);
      }
      expect(c.texto, id).toContain('Hola,');
      expect(c.texto, id).toContain('Metropolitana de Santiago');
    }
  });
});
