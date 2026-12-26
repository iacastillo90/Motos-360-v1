import supertest from 'supertest';
import { crearApp } from '../src/app';
import { leerEnv } from '../src/config/env';
import { crearLogger } from '../src/lib/logger';
import type { Rol } from '@motos360/shared';
import type { Cartero } from '../src/lib/correo';
import { crearOActualizarAdmin } from '../src/modules/auth/auth.service';

export const ORIGEN = 'http://localhost:8080';
export const ADMIN = { email: 'dueno@motos360.cl', clave: 'clave-de-prueba-123' };

export const VENDEDOR = { email: 'vendedor@motos360.cl', clave: 'clave-vendedor-123' };

export function app(factorLimites = 100, cartero?: Cartero) {
  const env = leerEnv({ NODE_ENV: 'test', MONGODB_URI: 'mongodb://x', JWT_SECRET: 'p'.repeat(40), CORS_ORIGINS: ORIGEN, TIENDA_URL: 'https://motos360.cl' });
  return crearApp({ env, log: crearLogger('silent', false), factorLimites, cartero, cachePublica: true });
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

/** Cliente con sesión abierta de un usuario del panel con el rol pedido (lo crea si no existe). */
export async function conRol(rol: Rol, a = app(), cuenta = rol === 'vendedor' ? VENDEDOR : ADMIN) {
  await crearOActualizarAdmin(cuenta.email, cuenta.clave, '', rol);
  const c = cliente(a);
  const r = await c.post('/v1/auth/login').send(cuenta);
  if (r.status !== 200) throw new Error(`login falló: ${r.status} ${JSON.stringify(r.body)}`);
  if (r.body.usuario?.rol !== rol) throw new Error(`el usuario ${cuenta.email} tiene rol ${r.body.usuario?.rol}, no ${rol}`);
  return c;
}
