/**
 * Hallazgo M7 (tarea 6.1): con NODE_ENV=production la API no parte con los secretos de ejemplo de
 * .env.example ni con un JWT_SECRET de menos de 64 caracteres. En desarrollo y pruebas sigue
 * partiendo como antes (docker compose de desarrollo y pruebas).
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { esValorDeEjemplo, leerEnv, MIN_JWT_PRODUCCION } from '../src/config/env';

const JWT_BUENO = 'a1'.repeat(32);
const prod = { NODE_ENV: 'production', MONGODB_URI: 'mongodb://x', JWT_SECRET: JWT_BUENO, IP_HASH_SECRET: 'b2'.repeat(32), CORS_ORIGINS: 'https://motos360.cl', TRUST_PROXY: '1' };

/** Las variables de .env.example tal cual (sin comentarios). */
function envEjemplo(): Record<string, string> {
  const texto = readFileSync(resolve(__dirname, '../../../.env.example'), 'utf8');
  const r: Record<string, string> = {};
  for (const l of texto.split('\n')) {
    const m = /^([A-Z0-9_]+)=(.*)$/.exec(l.trim());
    if (m) r[m[1]] = m[2].replace(/^"(.*)"$/, '$1');
  }
  return r;
}

describe('secretos en producción (M7)', () => {
  it('con un JWT_SECRET de 64 caracteres al azar parte', () => {
    expect(leerEnv(prod).JWT_SECRET).toBe(JWT_BUENO);
  });

  it(`en producción exige JWT_SECRET de ${MIN_JWT_PRODUCCION}+ caracteres`, () => {
    expect(() => leerEnv({ ...prod, JWT_SECRET: 'z'.repeat(63) })).toThrow(/JWT_SECRET.*64/);
    // Sin NODE_ENV también es producción
    expect(() => leerEnv({ ...prod, NODE_ENV: undefined, JWT_SECRET: 'z'.repeat(40) })).toThrow(/JWT_SECRET/);
  });

  it('en producción rechaza los valores de ejemplo de .env.example', () => {
    const ejemplo = envEjemplo();
    expect(esValorDeEjemplo(ejemplo.JWT_SECRET)).toBe(true);
    expect(esValorDeEjemplo(ejemplo.ADMIN_PASSWORD)).toBe(true);
    // El .env.example copiado tal cual, pasado a producción, no parte
    expect(() => leerEnv({ ...ejemplo, NODE_ENV: 'production' })).toThrow(/JWT_SECRET/);
    expect(() => leerEnv({ ...prod, JWT_SECRET: `cambia-esto-${'x'.repeat(64)}` })).toThrow(/JWT_SECRET tiene el valor de ejemplo/);
    expect(() => leerEnv({ ...prod, ADMIN_EMAIL: 'd@motos360.cl', ADMIN_PASSWORD: ejemplo.ADMIN_PASSWORD })).toThrow(/ADMIN_PASSWORD tiene el valor de ejemplo/);
    expect(() => leerEnv({ ...prod, SMTP_PASS: 'Cambia-Esto' })).toThrow(/SMTP_PASS/);
    expect(() => leerEnv({ ...prod, MP_ACCESS_TOKEN: 'APP_USR-1', MP_WEBHOOK_SECRET: 'cambia-esto' })).toThrow(/MP_WEBHOOK_SECRET/);
  });

  it('en desarrollo y pruebas el .env.example y los secretos cortos siguen sirviendo (docker compose, pruebas)', () => {
    const ejemplo = envEjemplo();
    expect(leerEnv(ejemplo).NODE_ENV).toBe('development');
    expect(leerEnv({ ...ejemplo, NODE_ENV: 'test', JWT_SECRET: 'p'.repeat(40) }).JWT_SECRET).toHaveLength(40);
  });
});
