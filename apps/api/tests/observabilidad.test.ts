/**
 * Tarea 6.6 (docs/OBSERVABILIDAD.md): id por solicitud, reporte único de errores, errores del
 * navegador y manejadores del proceso.
 */
import { EventEmitter } from 'node:events';
import { Writable } from 'node:stream';
import express from 'express';
import { pinoHttp } from 'pino-http';
import supertest from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { crearApp } from '../src/app';
import { leerEnv } from '../src/config/env';
import { generarIdSolicitud } from '../src/lib/id-solicitud';
import { crearLogger } from '../src/lib/logger';
import { crearCierre, manejarProceso } from '../src/lib/proceso';
import { reportarError, usarDestinoExterno } from '../src/lib/reportar-error';
import { manejarErrores } from '../src/middlewares/errores';
import { limpiarTexto } from '../src/modules/errores-cliente/errores-cliente.service';
import { ORIGEN } from './ayuda';

/** Logger que guarda las líneas en memoria (ya parseadas). */
function logEnMemoria() {
  const lineas: Record<string, unknown>[] = [];
  const destino = new Writable({
    write(trozo, _cod, listo) {
      for (const l of String(trozo).split('\n').filter(Boolean)) lineas.push(JSON.parse(l));
      listo();
    },
  });
  return { log: crearLogger('info', false, destino), lineas };
}

function appReal(factorLimites = 1) {
  const { log, lineas } = logEnMemoria();
  const env = leerEnv({ NODE_ENV: 'test', MONGODB_URI: 'mongodb://x', JWT_SECRET: 'p'.repeat(40), CORS_ORIGINS: ORIGEN, TIENDA_URL: 'https://motos360.cl' });
  return { app: crearApp({ env, log, factorLimites }), lineas };
}

/** App mínima con el mismo id por solicitud y el mismo manejador de errores que la API, y una ruta que falla. */
function appQueFalla() {
  const { log, lineas } = logEnMemoria();
  const app = express();
  app.use(pinoHttp({ logger: log, genReqId: generarIdSolicitud }));
  app.get('/falla', (req) => {
    req.log.info('Antes de fallar');
    throw new Error('detalle interno: conexión a mongodb://usuario:clave@host');
  });
  app.use(manejarErrores);
  return { app, lineas };
}

afterEach(() => usarDestinoExterno(null));

describe('id por solicitud', () => {
  it('cada respuesta trae X-Request-Id, distinto en cada solicitud', async () => {
    const { app } = appReal();
    const a = await supertest(app).get('/');
    const b = await supertest(app).get('/');
    expect(a.headers['x-request-id']).toMatch(/^[0-9a-f-]{36}$/);
    expect(b.headers['x-request-id']).not.toBe(a.headers['x-request-id']);
  });

  it('respeta un X-Request-Id entrante corto y seguro, y descarta uno raro', async () => {
    const { app } = appReal();
    const bueno = await supertest(app).get('/').set('X-Request-Id', 'proxy-abc_123.9');
    expect(bueno.headers['x-request-id']).toBe('proxy-abc_123.9');
    for (const malo of ['corto', 'a'.repeat(65), 'con espacio 12345', 'salto\\nde-linea', '<script>x</script>']) {
      const r = await supertest(app).get('/').set('X-Request-Id', malo);
      expect(r.headers['x-request-id']).not.toBe(malo);
      expect(r.headers['x-request-id']).toMatch(/^[0-9a-f-]{36}$/);
    }
  });

  it('la tienda puede leer la cabecera (CORS la expone)', async () => {
    const { app } = appReal();
    const r = await supertest(app).get('/v1/sitio').set('Origin', ORIGEN);
    expect(r.headers['access-control-expose-headers']).toContain('X-Request-Id');
  });

  it('el error 500 devuelve el id y ningún detalle interno; el id está en todas las líneas del log', async () => {
    const { app, lineas } = appQueFalla();
    const r = await supertest(app).get('/falla');
    expect(r.status).toBe(500);
    expect(r.body).toEqual({ error: 'Algo falló en el servidor. Intenta de nuevo.', id: r.headers['x-request-id'] });
    expect(JSON.stringify(r.body)).not.toContain('mongodb');
    const id = r.headers['x-request-id'];
    const propias = lineas.filter((l) => (l.req as { id?: string } | undefined)?.id === id);
    expect(propias.map((l) => l.msg)).toEqual(expect.arrayContaining(['Antes de fallar', 'Error no controlado']));
    const error = lineas.find((l) => l.msg === 'Error no controlado');
    expect(error).toMatchObject({ level: 50, origen: 'api', idSolicitud: id, ruta: '/falla', metodo: 'GET' });
  });

  it('el manejador de errores pasa por reportarError (y llegaría a la herramienta externa)', async () => {
    const destino = vi.fn();
    usarDestinoExterno(destino);
    const { app } = appQueFalla();
    const r = await supertest(app).get('/falla');
    expect(destino).toHaveBeenCalledOnce();
    const [err, ctx] = destino.mock.calls[0];
    expect((err as Error).message).toContain('detalle interno');
    expect(ctx).toMatchObject({ origen: 'api', idSolicitud: r.headers['x-request-id'] });
    expect(ctx).not.toHaveProperty('log');
  });

  it('los errores esperados (404, validación) no se reportan', async () => {
    const destino = vi.fn();
    usarDestinoExterno(destino);
    const { app } = appReal();
    await supertest(app).get('/no-existe');
    await supertest(app).post('/v1/errores-cliente').set('Origin', ORIGEN).set('X-Motos360', '1').send({ mensaje: '' });
    expect(destino).not.toHaveBeenCalled();
  });
});

describe('reportarError', () => {
  it('escribe con nivel error y nunca lanza, aunque falle la herramienta externa', () => {
    const { log, lineas } = logEnMemoria();
    usarDestinoExterno(() => {
      throw new Error('sin red');
    });
    expect(() => reportarError(new Error('x'), { log, origen: 'proceso', extra: { motivo: 'prueba' } })).not.toThrow();
    expect(lineas[0]).toMatchObject({ level: 50, origen: 'proceso', motivo: 'prueba' });
    expect(lineas[1]?.msg).toBe('No se pudo enviar el error a la herramienta externa');
  });
});

describe('POST /v1/errores-cliente', () => {
  const enviar = (app: express.Express, cuerpo: unknown) =>
    supertest(app).post('/v1/errores-cliente').set('Origin', ORIGEN).set('X-Motos360', '1').send(cuerpo as object);

  it('registra el error con reportarError, sin la consulta de la ruta ni datos personales', async () => {
    const { app, lineas } = appReal();
    const destino = vi.fn();
    usarDestinoExterno(destino);
    const r = await enviar(app, {
      mensaje: 'TypeError: x is undefined (cliente ana@correo.cl, fono +56 9 1234 5678)',
      ruta: '/pedido/P-2026-0001?t=TokenSecreto123',
      version: 'index-B4x_9z',
      tipo: 'promesa',
      pila: 'at f (https://motos360.cl/assets/index-B4x_9z.js:1:2345)',
    });
    expect(r.status).toBe(204);
    expect(destino).toHaveBeenCalledOnce();
    expect(destino.mock.calls[0][1]).toMatchObject({ origen: 'tienda', extra: { ruta: '/pedido/P-2026-0001', version: 'index-B4x_9z', tipo: 'promesa' } });
    const linea = lineas.find((l) => l.origen === 'tienda');
    expect(linea).toMatchObject({ level: 50, ruta: '/pedido/P-2026-0001' });
    const texto = JSON.stringify(linea);
    expect(texto).not.toContain('ana@correo.cl');
    expect(texto).not.toContain('1234 5678');
    expect(texto).not.toContain('TokenSecreto123');
    expect(texto).toContain('index-B4x_9z.js:1:2345');
  });

  it('valida el cuerpo: campos de más, ruta sin /, mensaje vacío o largo', async () => {
    const { app } = appReal();
    expect((await enviar(app, { mensaje: 'x', ruta: '/', email: 'a@b.cl' })).status).toBe(400);
    expect((await enviar(app, { mensaje: 'x', ruta: 'https://otro.cl/' })).status).toBe(400);
    expect((await enviar(app, { mensaje: '', ruta: '/' })).status).toBe(400);
    expect((await enviar(app, { mensaje: 'x'.repeat(301), ruta: '/' })).status).toBe(400);
    expect((await enviar(app, { mensaje: 'x', ruta: '/', version: 'a b' })).status).toBe(400);
    expect((await enviar(app, { mensaje: 'x', ruta: '/', pila: 'p'.repeat(5000) })).status).toBe(413);
  });

  it('exige el encabezado de la tienda (CSRF) como el resto de los POST', async () => {
    const { app } = appReal();
    const r = await supertest(app).post('/v1/errores-cliente').set('Origin', ORIGEN).send({ mensaje: 'x', ruta: '/' });
    expect(r.status).toBe(403);
  });

  it('tiene un límite estricto por IP', async () => {
    const { app } = appReal(1);
    for (let i = 0; i < 10; i++) expect((await enviar(app, { mensaje: `e${i}`, ruta: '/' })).status).toBe(204);
    const r = await enviar(app, { mensaje: 'otro', ruta: '/' });
    expect(r.status).toBe(429);
  });

  it('limpiarTexto oculta correos, números largos y el token del pedido', () => {
    expect(limpiarTexto('a pepe.p+1@mail.co.cl b')).toBe('a [correo] b');
    expect(limpiarTexto('rut 12.345.678-9')).toBe('rut [número]');
    expect(limpiarTexto('/pedido/P-1?t=abc')).toBe('/pedido/P-1?t=[oculto]');
  });
});

describe('manejadores del proceso', () => {
  function preparar() {
    const { log, lineas } = logEnMemoria();
    const pasos: string[] = [];
    let salida: (codigo: number) => void = () => {};
    const salio = new Promise<number>((r) => (salida = r));
    const cerrar = crearCierre({
      log,
      detener: () => pasos.push('tareas'),
      cerrarServidor: async () => void pasos.push('http'),
      desconectarMongo: async () => pasos.push('mongo'),
      salir: (c) => salida(c),
    });
    const proc = new EventEmitter();
    manejarProceso(proc, log, cerrar);
    return { proc, lineas, pasos, salio };
  }

  it('unhandledRejection se reporta y la API sigue', async () => {
    const { proc, lineas, pasos } = preparar();
    proc.emit('unhandledRejection', new Error('promesa olvidada'));
    expect(lineas[0]).toMatchObject({ level: 50, origen: 'proceso', motivo: 'unhandledRejection' });
    expect(pasos).toEqual([]);
  });

  it('uncaughtException se reporta y cierra en orden con código 1 (una sola vez)', async () => {
    const { proc, lineas, pasos, salio } = preparar();
    proc.emit('uncaughtException', new Error('roto'));
    proc.emit('SIGTERM');
    expect(await salio).toBe(1);
    expect(pasos).toEqual(['tareas', 'http', 'mongo']);
    expect(lineas[0]).toMatchObject({ level: 50, origen: 'proceso', motivo: 'uncaughtException' });
  });

  it('SIGTERM cierra en orden con código 0', async () => {
    const { proc, pasos, salio } = preparar();
    proc.emit('SIGTERM');
    expect(await salio).toBe(0);
    expect(pasos).toEqual(['tareas', 'http', 'mongo']);
  });
});
