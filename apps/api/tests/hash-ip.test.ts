/**
 * Hallazgo B6 de docs/AUDITORIA-SEGURIDAD.md: las IP se guardaban como SHA-256 sin sal (reversible
 * probando todas las IPv4). Ahora es un HMAC con IP_HASH_SECRET, obligatorio en producción.
 */
import { createHash, createHmac } from 'node:crypto';
import { afterAll, describe, expect, it } from 'vitest';
import { IP_HASH_SECRET_DESARROLLO, leerEnv } from '../src/config/env';
import { usarSecretoIp } from '../src/lib/hash-ip';
import { SolicitudModel } from '../src/modules/solicitudes/solicitud.model';
import { hashIp } from '../src/modules/solicitudes/solicitudes.service';
import { crearApp } from '../src/app';
import { crearLogger } from '../src/lib/logger';
import { ORIGEN, cliente } from './ayuda';

const prod = { NODE_ENV: 'production', MONGODB_URI: 'mongodb://x', JWT_SECRET: 'a1'.repeat(32), CORS_ORIGINS: 'https://motos360.cl', TRUST_PROXY: '1' };

describe('hash de IP con secreto (B6)', () => {
  afterAll(() => usarSecretoIp(IP_HASH_SECRET_DESARROLLO));

  it('en producción IP_HASH_SECRET es obligatoria, de 32+ caracteres y sin el valor de ejemplo', () => {
    expect(() => leerEnv(prod)).toThrow(/IP_HASH_SECRET/);
    expect(() => leerEnv({ ...prod, IP_HASH_SECRET: 'corta' })).toThrow(/IP_HASH_SECRET debe tener al menos 32/);
    expect(() => leerEnv({ ...prod, IP_HASH_SECRET: `cambia-esto-${'x'.repeat(40)}` })).toThrow(/IP_HASH_SECRET tiene el valor de ejemplo/);
    expect(leerEnv({ ...prod, IP_HASH_SECRET: 'b2'.repeat(32) }).IP_HASH_SECRET).toBe('b2'.repeat(32));
  });

  it('en desarrollo y pruebas, si falta, usa el de desarrollo', () => {
    expect(leerEnv({ ...prod, NODE_ENV: 'test' }).IP_HASH_SECRET).toBe(IP_HASH_SECRET_DESARROLLO);
    expect(leerEnv({ ...prod, NODE_ENV: 'development', IP_HASH_SECRET: '' }).IP_HASH_SECRET).toBe(IP_HASH_SECRET_DESARROLLO);
  });

  it('ya no es el SHA-256 sin sal y depende del secreto', () => {
    const ip = '203.0.113.50';
    usarSecretoIp('s'.repeat(40));
    const conS = hashIp(ip);
    expect(conS).toBe(createHmac('sha256', 's'.repeat(40)).update(ip).digest('hex').slice(0, 32));
    expect(conS).not.toBe(createHash('sha256').update(ip).digest('hex').slice(0, 32));
    usarSecretoIp('t'.repeat(40));
    expect(hashIp(ip)).not.toBe(conS);
  });

  it('la app usa el IP_HASH_SECRET del entorno para lo que guarda', async () => {
    const secreto = 'u'.repeat(48);
    const env = leerEnv({ NODE_ENV: 'test', MONGODB_URI: 'mongodb://x', JWT_SECRET: 'p'.repeat(40), CORS_ORIGINS: ORIGEN, TRUST_PROXY: '1', IP_HASH_SECRET: secreto });
    const a = crearApp({ env, log: crearLogger('silent', false), factorLimites: 100 });
    await cliente(a)
      .post('/v1/solicitudes/contacto')
      .set('X-Forwarded-For', '203.0.113.51')
      .send({ nombre: 'Prueba B6', email: 'b6@ejemplo.cl', mensaje: 'Hola, quiero saber si tienen repuestos.' })
      .expect(201);
    const s = await SolicitudModel.findOne({ email: 'b6@ejemplo.cl' }).lean();
    expect(s!.ipHash).toBe(createHmac('sha256', secreto).update('203.0.113.51').digest('hex').slice(0, 32));
  });
});
