/**
 * Tarea 8.1: con AMBIENTE=staging la API pide no indexar (X-Robots-Tag y robots.txt que bloquea todo).
 * En producción no aparece nada de esto.
 */
import supertest from 'supertest';
import { describe, expect, it } from 'vitest';
import { crearApp } from '../src/app';
import { leerEnv } from '../src/config/env';
import { crearLogger } from '../src/lib/logger';
import { esStaging } from '../src/middlewares/staging';
import { ORIGEN } from './ayuda';

const env = leerEnv({ NODE_ENV: 'test', MONGODB_URI: 'mongodb://x', JWT_SECRET: 'p'.repeat(40), CORS_ORIGINS: ORIGEN });
const api = (ambiente?: string) => supertest(crearApp({ env, log: crearLogger('silent', false), ambiente }));

describe('noindex en staging', () => {
  it('esStaging solo reconoce "staging"', () => {
    expect(esStaging('staging')).toBe(true);
    expect(esStaging(' Staging ')).toBe(true);
    expect(esStaging('production')).toBe(false);
    expect(esStaging('')).toBe(false);
    expect(esStaging(undefined)).toBe(false);
  });

  it('en staging todas las respuestas llevan X-Robots-Tag: noindex', async () => {
    const a = api('staging');
    for (const ruta of ['/salud', '/no-existe', '/v1/no-existe', '/.well-known/mcp/server-card.json']) {
      const r = await a.get(ruta);
      // (el MCP ya manda su propio X-Robots-Tag: noindex, también en producción)
      expect(r.headers['x-robots-tag'], ruta).toMatch(/^noindex/);
    }
  });

  it('en staging /robots.txt bloquea todo, también el MCP', async () => {
    const r = await api('staging').get('/robots.txt');
    expect(r.status).toBe(200);
    expect(r.text).toMatch(/^Disallow: \/$/m);
    expect(r.text).not.toMatch(/Allow: \/mcp/);
  });

  it('en producción no hay X-Robots-Tag y robots.txt deja el MCP abierto', async () => {
    for (const ambiente of [undefined, 'produccion']) {
      const a = api(ambiente);
      expect((await a.get('/salud')).headers['x-robots-tag']).toBeUndefined();
      const r = await a.get('/robots.txt');
      expect(r.headers['x-robots-tag']).toBeUndefined();
      expect(r.text).toContain('Allow: /mcp');
    }
  });
});
