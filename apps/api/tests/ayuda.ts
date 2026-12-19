import supertest from 'supertest';
import { crearApp } from '../src/app';
import { leerEnv } from '../src/config/env';
import { crearLogger } from '../src/lib/logger';
import { crearOActualizarAdmin } from '../src/modules/auth/auth.service';

export const ORIGEN = 'http://localhost:8080';
export const ADMIN = { email: 'dueno@motos360.cl', clave: 'clave-de-prueba-123' };

export function app(factorLimites = 100) {
  const env = leerEnv({ NODE_ENV: 'test', MONGODB_URI: 'mongodb://x', JWT_SECRET: 'p'.repeat(40), CORS_ORIGINS: ORIGEN });
  return crearApp({ env, log: crearLogger('silent', false), factorLimites });
}

/** Cliente con los encabezados que manda la tienda. */
export function cliente(a = app()) {
  const agente = supertest.agent(a);
  agente.set('Origin', ORIGEN).set('X-Motos360', '1');
  return agente;
}

/** Cliente con sesión del panel abierta. */
export async function admin(a = app()) {
  await crearOActualizarAdmin(ADMIN.email, ADMIN.clave);
  const c = cliente(a);
  const r = await c.post('/v1/auth/login').send(ADMIN);
  if (r.status !== 200) throw new Error(`login falló: ${r.status} ${JSON.stringify(r.body)}`);
  return c;
}
