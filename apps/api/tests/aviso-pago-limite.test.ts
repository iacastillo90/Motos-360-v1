/**
 * Hallazgo M2 (resto, tarea 6.1): el aviso de Mercado Pago tiene su propio límite de solicitudes por IP,
 * aparte del general, porque cada aviso válido consulta la API de Mercado Pago.
 */
import supertest from 'supertest';
import { describe, expect, it } from 'vitest';
import { crearApp } from '../src/app';
import { leerEnv } from '../src/config/env';
import { crearLogger } from '../src/lib/logger';
import { crearLimites } from '../src/middlewares/limites';
import { ORIGEN } from './ayuda';

const env = leerEnv({ NODE_ENV: 'test', MONGODB_URI: 'mongodb://x', JWT_SECRET: 'p'.repeat(40), CORS_ORIGINS: ORIGEN });

describe('límite del aviso de Mercado Pago', () => {
  it('existe un límite propio para el aviso', () => {
    const l = crearLimites(1);
    expect(l.avisoPago).toBeTypeOf('function');
  });

  it('pasado el tope por minuto responde 429 (Mercado Pago reintenta más tarde)', async () => {
    const app = crearApp({ env, log: crearLogger('silent', false), factorLimites: 1 });
    const pedir = () => supertest(app).post('/v1/pagos/mercadopago/aviso?type=otro&data.id=1').send({});
    for (let i = 0; i < 60; i++) expect((await pedir()).status).toBe(200);
    const r = await pedir();
    expect(r.status).toBe(429);
    expect(r.headers.ratelimit).toBeDefined();
    // El resto de la API, desde la misma IP, sigue respondiendo
    expect((await supertest(app).get('/salud')).status).not.toBe(429);
  });

  it('el límite es por app (no se comparte entre instancias de prueba)', async () => {
    const app = crearApp({ env, log: crearLogger('silent', false), factorLimites: 1 });
    expect((await supertest(app).post('/v1/pagos/mercadopago/aviso?type=otro&data.id=1').send({})).status).toBe(200);
  });
});
