/**
 * Hallazgo M6 (tarea 6.1): con NODE_ENV=production y TRUST_PROXY=0 la API deja una advertencia al
 * arrancar y un error en el log si ve llegar solicitudes por un proxy (X-Forwarded-For).
 */
import express from 'express';
import supertest from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { advertenciasConfig, leerEnv } from '../src/config/env';
import { avisarProxySinConfigurar, MENSAJE_PROXY_SIN_CONFIGURAR } from '../src/middlewares/proxy';

const prod = { NODE_ENV: 'production', MONGODB_URI: 'mongodb://x', JWT_SECRET: 'a1'.repeat(32), IP_HASH_SECRET: 'b2'.repeat(32), CORS_ORIGINS: 'https://motos360.cl', TRUST_PROXY: '1' };

describe('TRUST_PROXY en producción (M6)', () => {
  it('con TRUST_PROXY=0 en producción hay una advertencia para el log de inicio', () => {
    const a = advertenciasConfig(leerEnv({ ...prod, TRUST_PROXY: '0' }));
    expect(a).toHaveLength(1);
    expect(a[0]).toMatch(/TRUST_PROXY=0 en producción/);
    expect(advertenciasConfig(leerEnv(prod))).toEqual([]);
    expect(advertenciasConfig(leerEnv({ ...prod, NODE_ENV: 'development', TRUST_PROXY: '0' }))).toEqual([]);
  });

  const appCon = (env: { NODE_ENV: 'production' | 'development' | 'test'; TRUST_PROXY: number }, log: { error: ReturnType<typeof vi.fn> }) => {
    const a = express();
    a.set('trust proxy', env.TRUST_PROXY);
    a.use(avisarProxySinConfigurar(env, log as never));
    a.get('/', (_req, res) => void res.send('ok'));
    return a;
  };

  it('si llega X-Forwarded-For con TRUST_PROXY=0 en producción, deja un error una sola vez', async () => {
    const log = { error: vi.fn() };
    const a = appCon({ NODE_ENV: 'production', TRUST_PROXY: 0 }, log);
    await supertest(a).get('/').expect(200);
    expect(log.error).not.toHaveBeenCalled();
    await supertest(a).get('/').set('X-Forwarded-For', '203.0.113.5').expect(200);
    await supertest(a).get('/').set('X-Forwarded-For', '203.0.113.6').expect(200);
    expect(log.error).toHaveBeenCalledTimes(1);
    expect(log.error.mock.calls[0][1]).toBe(MENSAJE_PROXY_SIN_CONFIGURAR);
  });

  it('con TRUST_PROXY=1, o fuera de producción, no avisa', async () => {
    for (const env of [{ NODE_ENV: 'production', TRUST_PROXY: 1 }, { NODE_ENV: 'development', TRUST_PROXY: 0 }] as const) {
      const log = { error: vi.fn() };
      await supertest(appCon(env, log)).get('/').set('X-Forwarded-For', '203.0.113.5').expect(200);
      expect(log.error).not.toHaveBeenCalled();
    }
  });
});
