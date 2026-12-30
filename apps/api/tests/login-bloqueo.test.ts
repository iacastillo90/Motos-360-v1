/**
 * Hallazgo M3 (tarea 6.1): el bloqueo tras 5 claves malas es por correo + IP. Quien escribe claves
 * malas con el correo del dueño desde otra conexión se bloquea a sí mismo, no al dueño.
 */
import mongoose from 'mongoose';
import supertest from 'supertest';
import { describe, expect, it } from 'vitest';
import { crearApp } from '../src/app';
import { leerEnv } from '../src/config/env';
import { crearLogger } from '../src/lib/logger';
import { crearOActualizarAdmin, ingresar } from '../src/modules/auth/auth.service';
import { IntentoIngresoModel } from '../src/modules/auth/intento-ingreso.model';
import { ORIGEN } from './ayuda';

// Detrás de un proxy (TRUST_PROXY=1) la IP del cliente sale de X-Forwarded-For
const env = leerEnv({ NODE_ENV: 'test', MONGODB_URI: 'mongodb://x', JWT_SECRET: 'p'.repeat(40), CORS_ORIGINS: ORIGEN, TRUST_PROXY: '1' });
const app = crearApp({ env, log: crearLogger('silent', false), factorLimites: 100 });
const login = (ip: string, email: string, clave: string) =>
  supertest(app).post('/v1/auth/login').set('Origin', ORIGEN).set('X-Motos360', '1').set('X-Forwarded-For', ip).send({ email, clave });

describe('bloqueo por intentos fallidos (correo + IP)', () => {
  it('5 claves malas desde una IP no dejan fuera al dueño que entra desde otra', async () => {
    await crearOActualizarAdmin('m3@motos360.cl', 'clave-correcta-m3');
    for (let i = 0; i < 5; i++) await login('203.0.113.9', 'm3@motos360.cl', 'mala').expect(401);
    // El atacante queda bloqueado, aunque ahora acierte
    const r = await login('203.0.113.9', 'm3@motos360.cl', 'clave-correcta-m3').expect(429);
    expect(r.body.error).toMatch(/Espera 15 minutos/);
    // El dueño, desde su conexión, entra sin problema
    await login('198.51.100.7', 'm3@motos360.cl', 'clave-correcta-m3').expect(200);
  });

  it('el bloqueo de una IP es solo para ese correo', async () => {
    await crearOActualizarAdmin('m3b@motos360.cl', 'clave-correcta-m3b');
    for (let i = 0; i < 5; i++) await login('203.0.113.10', 'otro@motos360.cl', 'mala').expect(401);
    await login('203.0.113.10', 'otro@motos360.cl', 'mala').expect(429);
    await login('203.0.113.10', 'm3b@motos360.cl', 'clave-correcta-m3b').expect(200);
  });

  it('un correo que no existe se bloquea igual (el 429 no delata qué correos tienen cuenta)', async () => {
    for (let i = 0; i < 5; i++) await login('203.0.113.11', 'nadie-m3@motos360.cl', 'mala').expect(401);
    await login('203.0.113.11', 'nadie-m3@motos360.cl', 'mala').expect(429);
  });

  it('entrar bien borra los fallos de esa IP', async () => {
    await crearOActualizarAdmin('m3c@motos360.cl', 'clave-correcta-m3c');
    for (let i = 0; i < 4; i++) await login('203.0.113.12', 'm3c@motos360.cl', 'mala').expect(401);
    await login('203.0.113.12', 'm3c@motos360.cl', 'clave-correcta-m3c').expect(200);
    for (let i = 0; i < 4; i++) await login('203.0.113.12', 'm3c@motos360.cl', 'mala').expect(401);
    await login('203.0.113.12', 'm3c@motos360.cl', 'clave-correcta-m3c').expect(200);
  });

  it('restablecer la clave (crear-admin) libera los bloqueos del correo', async () => {
    await crearOActualizarAdmin('m3d@motos360.cl', 'clave-correcta-m3d');
    for (let i = 0; i < 5; i++) await login('203.0.113.13', 'm3d@motos360.cl', 'mala').expect(401);
    await login('203.0.113.13', 'm3d@motos360.cl', 'clave-correcta-m3d').expect(429);
    await crearOActualizarAdmin('m3d@motos360.cl', 'clave-correcta-m3d');
    await login('203.0.113.13', 'm3d@motos360.cl', 'clave-correcta-m3d').expect(200);
  });

  it('intentos simultáneos se cuentan todos (incremento atómico)', async () => {
    await crearOActualizarAdmin('m3e@motos360.cl', 'clave-correcta-m3e');
    await Promise.allSettled(Array.from({ length: 5 }, () => ingresar('m3e@motos360.cl', 'mala', '203.0.113.14')));
    await expect(ingresar('m3e@motos360.cl', 'clave-correcta-m3e', '203.0.113.14')).rejects.toMatchObject({ status: 429 });
  });

  it('no guarda la IP y cada registro se borra solo (índice TTL en expira)', async () => {
    const d = await IntentoIngresoModel.findOne({ email: 'nadie-m3@motos360.cl' }).lean();
    expect(d).toBeTruthy();
    expect(JSON.stringify(d)).not.toContain('203.0.113');
    expect(d!.expira.getTime()).toBeGreaterThan(Date.now());
    const indices = await mongoose.connection.collection('intentos_ingreso').indexes();
    expect(indices.find((i) => i.key.expira === 1)?.expireAfterSeconds).toBe(0);
  });
});
