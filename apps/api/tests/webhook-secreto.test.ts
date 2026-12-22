/**
 * Tarea 1.7: en producción, con Mercado Pago, la clave de los avisos (MP_WEBHOOK_SECRET) es obligatoria
 * y los avisos sin firma o con firma mala se rechazan.
 */
import { createHmac } from 'node:crypto';
import supertest from 'supertest';
import { describe, expect, it } from 'vitest';
import { crearApp } from '../src/app';
import { leerEnv, type Env } from '../src/config/env';
import { crearLogger } from '../src/lib/logger';
import { crearMercadoPago } from '../src/modules/pedidos/pasarela';
import { ORIGEN } from './ayuda';

const SECRETO = 'secreto-de-webhook-prod';
const base = {
  MONGODB_URI: 'mongodb://x',
  JWT_SECRET: 'p'.repeat(64),
  IP_HASH_SECRET: 'q'.repeat(64),
  CORS_ORIGINS: ORIGEN,
  // Puerto cerrado: si un aviso llegara a consultar el pago, fallaría con 500 (no con 401)
  MP_API_URL: 'http://127.0.0.1:9',
};
const firmar = (id: string, ts: string, idSolicitud = 'req-1', secreto = SECRETO) =>
  `ts=${ts},v1=${createHmac('sha256', secreto).update(`id:${id};request-id:${idSolicitud};ts:${ts};`).digest('hex')}`;
const segundos = (ms: number) => String(Math.floor(ms / 1000));

describe('leerEnv y MP_WEBHOOK_SECRET', () => {
  it('en producción con MP_ACCESS_TOKEN y sin clave, la API no arranca', () => {
    expect(() => leerEnv({ ...base, NODE_ENV: 'production', MP_ACCESS_TOKEN: 'APP_USR-1' })).toThrow(/MP_WEBHOOK_SECRET/);
    expect(() => leerEnv({ ...base, NODE_ENV: 'production', MP_ACCESS_TOKEN: 'APP_USR-1', MP_WEBHOOK_SECRET: '' })).toThrow(/MP_WEBHOOK_SECRET/);
  });

  it('en producción con clave, o sin Mercado Pago, arranca', () => {
    expect(leerEnv({ ...base, NODE_ENV: 'production', MP_ACCESS_TOKEN: 'APP_USR-1', MP_WEBHOOK_SECRET: SECRETO }).MP_WEBHOOK_SECRET).toBe(SECRETO);
    expect(leerEnv({ ...base, NODE_ENV: 'production' }).MP_ACCESS_TOKEN).toBeUndefined();
  });

  it('en desarrollo y pruebas la clave sigue siendo opcional', () => {
    expect(leerEnv({ ...base, NODE_ENV: 'development', MP_ACCESS_TOKEN: 'TEST-1' }).MP_WEBHOOK_SECRET).toBeUndefined();
    expect(leerEnv({ ...base, NODE_ENV: 'test', MP_ACCESS_TOKEN: 'TEST-1' }).MP_WEBHOOK_SECRET).toBeUndefined();
  });
});

describe('avisoValido', () => {
  const envProd = () => leerEnv({ ...base, NODE_ENV: 'production', MP_ACCESS_TOKEN: 'APP_USR-1', MP_WEBHOOK_SECRET: SECRETO });

  it('acepta un aviso bien firmado, también reintentos con ts antiguo (el pago se vuelve a consultar)', () => {
    const p = crearMercadoPago(envProd());
    expect(p.avisoValido({ firma: firmar('42', segundos(Date.now())), idSolicitud: 'req-1' }, '42')).toBe(true);
    expect(p.avisoValido({ firma: firmar('42', '1700000000'), idSolicitud: 'req-1' }, '42')).toBe(true);
  });

  it('rechaza firma mala y ts no numérico', () => {
    const p = crearMercadoPago(envProd());
    expect(p.avisoValido({ firma: firmar('42', segundos(Date.now()), 'req-1', 'otra'), idSolicitud: 'req-1' }, '42')).toBe(false);
    expect(p.avisoValido({ firma: firmar('42', 'abc'), idSolicitud: 'req-1' }, '42')).toBe(false);
  });

  it('sin clave: rechaza en producción (segunda barrera) y acepta en desarrollo', () => {
    const prod: Env = { ...envProd(), MP_WEBHOOK_SECRET: undefined };
    expect(crearMercadoPago(prod).avisoValido({}, '42')).toBe(false);
    const dev = leerEnv({ ...base, NODE_ENV: 'development', MP_ACCESS_TOKEN: 'TEST-1' });
    expect(crearMercadoPago(dev).avisoValido({}, '42')).toBe(true);
  });
});

describe('POST /v1/pagos/mercadopago/aviso en producción', () => {
  const app = crearApp({
    env: leerEnv({ ...base, NODE_ENV: 'production', MP_ACCESS_TOKEN: 'APP_USR-1', MP_WEBHOOK_SECRET: SECRETO }),
    log: crearLogger('silent', false),
    factorLimites: 100,
  });
  const aviso = (id: string) => supertest(app).post(`/v1/pagos/mercadopago/aviso?type=payment&data.id=${id}`).send({ type: 'payment', data: { id } });

  it('sin firma responde 401', async () => {
    await aviso('123').expect(401);
  });

  it('con firma de otra clave responde 401', async () => {
    await aviso('123').set('x-signature', firmar('123', segundos(Date.now()), 'req-1', 'otra-clave')).set('x-request-id', 'req-1').expect(401);
  });

  it('con firma válida pasa la firma (y va a consultar el pago)', async () => {
    // Mercado Pago no está disponible en la prueba: el 500 muestra que pasó la firma y pidió reintento
    await aviso('123').set('x-signature', firmar('123', segundos(Date.now()))).set('x-request-id', 'req-1').expect(500);
  });
});
