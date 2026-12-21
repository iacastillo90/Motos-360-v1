/**
 * Hallazgo M1 (docs/AUDITORIA-SEGURIDAD.md): el enlace privado del pedido (?t=) no queda en los logs
 * de acceso. El enlace que reciben los clientes no cambia (los correos ya enviados siguen sirviendo).
 */
import { Writable } from 'node:stream';
import supertest from 'supertest';
import { describe, expect, it } from 'vitest';
import { crearApp } from '../src/app';
import { leerEnv } from '../src/config/env';
import { crearLogger, ocultarTokenUrl, serializarSolicitud } from '../src/lib/logger';
import { ORIGEN } from './ayuda';

const TOKEN = 'TokenPrivadoDelPedido_1234567890abcdef';

function appConLog() {
  const lineas: string[] = [];
  const destino = new Writable({
    write(trozo, _cod, listo) {
      lineas.push(...String(trozo).split('\n').filter(Boolean));
      listo();
    },
  });
  const env = leerEnv({ NODE_ENV: 'test', MONGODB_URI: 'mongodb://x', JWT_SECRET: 'p'.repeat(40), CORS_ORIGINS: ORIGEN, TIENDA_URL: 'https://motos360.cl', PAGO_SIMULADO: 'true' });
  const app = crearApp({ env, log: crearLogger('info', false, destino), factorLimites: 100 });
  return { app, lineas };
}

describe('ocultarTokenUrl', () => {
  it('oculta t en la consulta y deja el resto', () => {
    expect(ocultarTokenUrl(`/v1/pedidos/P-2026-0001?t=${TOKEN}`)).toBe('/v1/pedidos/P-2026-0001?t=[oculto]');
    expect(ocultarTokenUrl(`/v1/pedidos/P-2026-0001/verificar?x=1&t=${TOKEN}&y=2`)).toBe('/v1/pedidos/P-2026-0001/verificar?x=1&t=[oculto]&y=2');
    expect(ocultarTokenUrl(`https://motos360.cl/pedido/P-2026-0001?t=${TOKEN}&payment_id=9`)).toBe('https://motos360.cl/pedido/P-2026-0001?t=[oculto]&payment_id=9');
  });

  it('oculta la vuelta del pago simulado y un t codificado dentro de otra URL', () => {
    expect(ocultarTokenUrl(`/v1/pagos/simulado/P-2026-0001?vuelta=https%3A%2F%2Fmotos360.cl%2Fpedido%2FP-2026-0001%3Ft%3D${TOKEN}`)).not.toContain(TOKEN);
    expect(ocultarTokenUrl(`/otra?url=https%3A%2F%2Fx%2Fp%3Fa%3D1%26t%3D${TOKEN}`)).not.toContain(TOKEN);
  });

  it('no toca parámetros que solo terminan en t', () => {
    expect(ocultarTokenUrl('/v1/productos?texto=casco&limit=5')).toBe('/v1/productos?texto=casco&limit=5');
  });

  it('el serializador oculta el token en la URL y en el Referer', () => {
    const s = serializarSolicitud({ method: 'GET', url: `/v1/pedidos/P-2026-0001?t=${TOKEN}`, headers: { referer: `https://motos360.cl/pedido/P-2026-0001?t=${TOKEN}`, host: 'api' } });
    expect(JSON.stringify(s)).not.toContain(TOKEN);
    expect(s.headers?.host).toBe('api');
  });
});

describe('logs de acceso', () => {
  it('GET /v1/pedidos/:numero?t= no deja el token en el log', async () => {
    const { app, lineas } = appConLog();
    await supertest(app)
      .get(`/v1/pedidos/P-2026-0001?t=${TOKEN}`)
      .set('Origin', ORIGEN)
      .set('X-Motos360', '1')
      .set('Referer', `https://motos360.cl/pedido/P-2026-0001?t=${TOKEN}`);
    const acceso = lineas.map((l) => JSON.parse(l)).find((l) => l.req?.url?.startsWith('/v1/pedidos/'));
    expect(acceso?.req.url).toBe('/v1/pedidos/P-2026-0001?t=[oculto]');
    expect(lineas.join('\n')).not.toContain(TOKEN);
  });

  it('POST /verificar y el pago simulado tampoco lo dejan', async () => {
    const { app, lineas } = appConLog();
    await supertest(app).post(`/v1/pedidos/P-2026-0001/verificar?t=${TOKEN}`).set('Origin', ORIGEN).set('X-Motos360', '1').send({ idPago: '1' });
    await supertest(app).get(`/v1/pagos/simulado/P-2026-0001?vuelta=${encodeURIComponent(`https://motos360.cl/pedido/P-2026-0001?t=${TOKEN}`)}`);
    expect(lineas.length).toBeGreaterThan(1);
    expect(lineas.join('\n')).not.toContain(TOKEN);
  });
});
