/**
 * Tarea 1.8: el pago simulado es seguro por defecto.
 * - Solo con PAGO_SIMULADO=true explícito y NODE_ENV development o test.
 * - Nunca con NODE_ENV=production, aunque PAGO_SIMULADO esté activo.
 * - Sin NODE_ENV, la API funciona como production.
 * - Venta en línea encendida sin MP_ACCESS_TOKEN: POST /v1/pedidos responde 503 y el arranque deja un error en el log.
 */
import pino from 'pino';
import supertest from 'supertest';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import type { NuevoPedido } from '@motos360/shared';
import { crearApp } from '../src/app';
import { leerEnv } from '../src/config/env';
import { crearLogger } from '../src/lib/logger';
import { ProductoModel } from '../src/modules/catalogo/producto.model';
import { elegirPasarela } from '../src/modules/pedidos/pasarela';
import { PedidoModel } from '../src/modules/pedidos/pedido.model';
import { revisarPagosAlArrancar } from '../src/modules/pedidos/revisar-pagos';
import { SitioModel } from '../src/modules/sitio/sitio.model';
import { cargarCatalogoInicial } from '../src/seed/seed';
import { ORIGEN } from './ayuda';

const base = { MONGODB_URI: 'mongodb://x', JWT_SECRET: 'p'.repeat(40), CORS_ORIGINS: ORIGEN, TIENDA_URL: ORIGEN, API_PUBLIC_URL: 'http://localhost:4000' };
const silencio = () => crearLogger('silent', false);
const appCon = (fuente: Record<string, string>) => crearApp({ env: leerEnv({ ...base, ...fuente }), log: silencio(), factorLimites: 100 });

/** Un logger que guarda lo que escribe, para revisar los avisos. */
function loggerQueAnota() {
  const lineas: { level: number; msg: string; pasarela?: string }[] = [];
  const log = pino({ level: 'info' }, { write: (s: string) => void lineas.push(JSON.parse(s)) });
  return { log, lineas };
}

const pedidoBase = (): NuevoPedido => ({
  items: [{ productoId: 'motor-baterias-02', cantidad: 1 }],
  cliente: { nombre: 'María González', email: 'maria@correo.cl', telefono: '+56 9 1234 5678', rut: '12.345.678-5' },
  despacho: { tipo: 'rm', direccion: 'Av. Siempre Viva 742', comuna: 'Ñuñoa' },
  aceptaTerminos: true,
});
const crearPedido = (app: ReturnType<typeof crearApp>) => supertest(app).post('/v1/pedidos').set('Origin', ORIGEN).set('X-Motos360', '1').send(pedidoBase());
const stock = async (slug: string) => (await ProductoModel.findOne({ slug }).lean())!.stock;
const ventaEnLinea = (v: boolean) => SitioModel.updateOne({ _id: 'principal' }, { $set: { 'contenido.tienda.ventaEnLinea': v } });

beforeAll(async () => {
  await cargarCatalogoInicial();
  await ProductoModel.updateMany({ slug: /^motor-baterias-/ }, { $set: { stock: 500 } });
  await ventaEnLinea(true);
});

afterEach(() => vi.restoreAllMocks());

describe('NODE_ENV', () => {
  it('sin NODE_ENV (o vacío) la API funciona como production y lo avisa', () => {
    const aviso = vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(leerEnv({ ...base }).NODE_ENV).toBe('production');
    expect(leerEnv({ ...base, NODE_ENV: '' }).NODE_ENV).toBe('production');
    expect(leerEnv({ ...base }).COOKIE_SECURE).toBe(true);
    expect(aviso.mock.calls.some(([m]) => /NODE_ENV no está definido/.test(String(m)))).toBe(true);
  });

  it('un valor desconocido no arranca', () => {
    expect(() => leerEnv({ ...base, NODE_ENV: 'prod' })).toThrow(/NODE_ENV/);
  });
});

describe('qué pasarela queda activa', () => {
  const pasarela = (fuente: Record<string, string>) => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    return elegirPasarela(leerEnv({ ...base, ...fuente }));
  };

  it('la simulada solo con PAGO_SIMULADO=true explícito en development o test', () => {
    expect(pasarela({ NODE_ENV: 'development', PAGO_SIMULADO: 'true' })).toBe('simulada');
    expect(pasarela({ NODE_ENV: 'test', PAGO_SIMULADO: 'true' })).toBe('simulada');
    expect(pasarela({ NODE_ENV: 'development' })).toBe('ninguna');
    expect(pasarela({ NODE_ENV: 'test' })).toBe('ninguna');
    expect(pasarela({ NODE_ENV: 'development', PAGO_SIMULADO: 'false' })).toBe('ninguna');
  });

  it('nunca en production, aunque PAGO_SIMULADO esté activo', () => {
    expect(pasarela({ NODE_ENV: 'production', PAGO_SIMULADO: 'true' })).toBe('ninguna');
    expect(pasarela({ NODE_ENV: 'production', PAGO_SIMULADO: '1' })).toBe('ninguna');
  });

  it('nunca sin NODE_ENV, aunque PAGO_SIMULADO esté activo', () => {
    expect(pasarela({ PAGO_SIMULADO: 'true' })).toBe('ninguna');
    expect(pasarela({ NODE_ENV: '', PAGO_SIMULADO: 'true' })).toBe('ninguna');
  });

  it('con MP_ACCESS_TOKEN siempre Mercado Pago, también con PAGO_SIMULADO', () => {
    expect(pasarela({ NODE_ENV: 'development', PAGO_SIMULADO: 'true', MP_ACCESS_TOKEN: 'TEST-1' })).toBe('mercadopago');
  });

  it('al crear la app registra qué pasarela quedó activa', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const casos: [Record<string, string>, string, RegExp][] = [
      [{ NODE_ENV: 'development', PAGO_SIMULADO: 'true' }, 'simulada', /pago simulado/],
      [{ NODE_ENV: 'production' }, 'ninguna', /no puede cobrar/],
      [{ NODE_ENV: 'production', MP_ACCESS_TOKEN: 'APP_USR-1', MP_WEBHOOK_SECRET: 's' }, 'mercadopago', /Mercado Pago/],
    ];
    for (const [fuente, esperada, mensaje] of casos) {
      const { log, lineas } = loggerQueAnota();
      crearApp({ env: leerEnv({ ...base, ...fuente }), log, factorLimites: 100 });
      const l = lineas.find((x) => x.pasarela);
      expect(l?.pasarela).toBe(esperada);
      expect(l?.msg).toMatch(mensaje);
    }
  });

  it('PAGO_SIMULADO en production deja un error en el log', () => {
    const { log, lineas } = loggerQueAnota();
    crearApp({ env: leerEnv({ ...base, NODE_ENV: 'production', PAGO_SIMULADO: 'true' }), log, factorLimites: 100 });
    expect(lineas.some((l) => l.level === 50 && /PAGO_SIMULADO=true se ignora/.test(l.msg))).toBe(true);
  });
});

describe('las rutas del pago simulado', () => {
  it('no existen en production aunque PAGO_SIMULADO esté activo', async () => {
    const app = appCon({ NODE_ENV: 'production', PAGO_SIMULADO: 'true' });
    await supertest(app).get('/v1/pagos/simulado/P-2026-0001?vuelta=x').expect(404);
    // Sin la ruta, el POST cae en el resto de la API y lo frena la revisión de origen
    const post = await supertest(app).post('/v1/pagos/simulado/P-2026-0001').type('form').send({ resultado: 'approved' });
    expect([403, 404]).toContain(post.status);
  });

  it('no existen sin NODE_ENV aunque PAGO_SIMULADO esté activo', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const app = appCon({ PAGO_SIMULADO: 'true' });
    await supertest(app).get('/v1/pagos/simulado/P-2026-0001?vuelta=x').expect(404);
  });

  it('no existen en development sin PAGO_SIMULADO', async () => {
    const app = appCon({ NODE_ENV: 'development' });
    await supertest(app).get('/v1/pagos/simulado/P-2026-0001?vuelta=x').expect(404);
  });

  it('con PAGO_SIMULADO en development exigen el enlace privado del pedido (?t=)', async () => {
    const app = appCon({ NODE_ENV: 'development', PAGO_SIMULADO: 'true' });
    const r = await crearPedido(app).expect(201);
    const { numero, token } = r.body;
    const buena = `${ORIGEN}/pedido/${numero}?t=${token}`;
    const sinToken = `${ORIGEN}/pedido/${numero}`;
    const otroToken = `${ORIGEN}/pedido/${numero}?t=${'x'.repeat(32)}`;
    await supertest(app).get(`/v1/pagos/simulado/${numero}?vuelta=${encodeURIComponent(buena)}`).expect(200);
    await supertest(app).get(`/v1/pagos/simulado/${numero}?vuelta=${encodeURIComponent(sinToken)}`).expect(404);
    for (const vuelta of [sinToken, otroToken]) {
      await supertest(app).post(`/v1/pagos/simulado/${numero}`).type('form').send({ vuelta, resultado: 'approved' }).expect(404);
    }
    const ok = await supertest(app).post(`/v1/pagos/simulado/${numero}`).type('form').send({ vuelta: buena, resultado: 'approved' }).expect(303);
    expect(new URL(ok.headers.location).searchParams.get('status')).toBe('approved');
  });
});

describe('venta en línea encendida sin Mercado Pago', () => {
  for (const [nombre, fuente] of [
    ['production', { NODE_ENV: 'production' }],
    ['production con PAGO_SIMULADO', { NODE_ENV: 'production', PAGO_SIMULADO: 'true' }],
    ['sin NODE_ENV con PAGO_SIMULADO', { PAGO_SIMULADO: 'true' }],
    ['development sin PAGO_SIMULADO', { NODE_ENV: 'development' }],
  ] as [string, Record<string, string>][]) {
    it(`${nombre}: POST /v1/pedidos responde 503 sin crear el pedido ni tocar el stock`, async () => {
      vi.spyOn(console, 'warn').mockImplementation(() => {});
      const app = appCon(fuente);
      const antes = { stock: await stock('motor-baterias-02'), pedidos: await PedidoModel.countDocuments() };
      const r = await crearPedido(app).expect(503);
      expect(r.body.error).toMatch(/WhatsApp/);
      expect(await stock('motor-baterias-02')).toBe(antes.stock);
      expect(await PedidoModel.countDocuments()).toBe(antes.pedidos);
    });
  }

  it('con la venta en línea apagada sigue respondiendo 403 (pedidos por WhatsApp)', async () => {
    await ventaEnLinea(false);
    try {
      await crearPedido(appCon({ NODE_ENV: 'production' })).expect(403);
    } finally {
      await ventaEnLinea(true);
    }
  });

  it('el arranque deja un error claro en el log', async () => {
    const { log, lineas } = loggerQueAnota();
    expect(await revisarPagosAlArrancar(leerEnv({ ...base, NODE_ENV: 'production', PAGO_SIMULADO: 'true' }), log)).toBe(true);
    const error = lineas.find((l) => l.level === 50);
    expect(error?.msg).toMatch(/venta en línea está encendida pero no hay MP_ACCESS_TOKEN/);
  });

  it('el arranque no avisa nada si hay Mercado Pago, pago simulado válido o la venta está apagada', async () => {
    const { log, lineas } = loggerQueAnota();
    expect(await revisarPagosAlArrancar(leerEnv({ ...base, NODE_ENV: 'production', MP_ACCESS_TOKEN: 'APP_USR-1', MP_WEBHOOK_SECRET: 's' }), log)).toBe(false);
    expect(await revisarPagosAlArrancar(leerEnv({ ...base, NODE_ENV: 'development', PAGO_SIMULADO: 'true' }), log)).toBe(false);
    await ventaEnLinea(false);
    try {
      expect(await revisarPagosAlArrancar(leerEnv({ ...base, NODE_ENV: 'production' }), log)).toBe(false);
    } finally {
      await ventaEnLinea(true);
    }
    expect(lineas.filter((l) => l.level >= 50)).toHaveLength(0);
  });
});
