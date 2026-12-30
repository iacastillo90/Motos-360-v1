/**
 * Tarea 6.6 (docs/OBSERVABILIDAD.md §4): Sentry solo en producción y staging, sin datos personales.
 */
import * as Sentry from '@sentry/node';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { leerEnv } from '../src/config/env';
import { reportarError, usarDestinoExterno } from '../src/lib/reportar-error';
import { ambienteSentry, cerrarSentry, conectarSentry, limpiarEvento, limpiarTextoSentry, opcionesSentry, type SdkSentry } from '../src/lib/sentry';

const DSN = 'https://clavepublica@o123.ingest.sentry.io/456';
const logMudo = { error: vi.fn() };

function sdkFalso() {
  const sdk = {
    init: vi.fn(),
    captureException: vi.fn(),
    close: vi.fn(async () => true),
  } satisfies SdkSentry;
  return sdk;
}

afterEach(async () => {
  await cerrarSentry();
  usarDestinoExterno(null);
});

describe('cuándo se activa', () => {
  it('ambiente: solo con NODE_ENV=production; staging con AMBIENTE=staging', () => {
    expect(ambienteSentry('production', undefined)).toBe('production');
    expect(ambienteSentry('production', 'staging')).toBe('staging');
    expect(ambienteSentry('production', ' Staging ')).toBe('staging');
    expect(ambienteSentry('development', 'staging')).toBeNull();
    expect(ambienteSentry('test', undefined)).toBeNull();
  });

  it('sin DSN no se activa, aunque sea producción', () => {
    const sdk = sdkFalso();
    expect(conectarSentry({ NODE_ENV: 'production', ERRORES_DSN: undefined, ERRORES_VERSION: undefined }, undefined, sdk)).toBeNull();
    expect(sdk.init).not.toHaveBeenCalled();
  });

  it('con DSN en desarrollo o pruebas no se activa ni envía nada', () => {
    const sdk = sdkFalso();
    for (const NODE_ENV of ['development', 'test'] as const) {
      expect(conectarSentry({ NODE_ENV, ERRORES_DSN: DSN, ERRORES_VERSION: undefined }, undefined, sdk)).toBeNull();
    }
    reportarError(new Error('x'), { log: logMudo, origen: 'api' });
    expect(sdk.init).not.toHaveBeenCalled();
    expect(sdk.captureException).not.toHaveBeenCalled();
  });

  it('en producción y staging se activa con el ambiente correcto y sin recoger datos de la solicitud', () => {
    const sdk = sdkFalso();
    expect(conectarSentry({ NODE_ENV: 'production', ERRORES_DSN: DSN, ERRORES_VERSION: 'abc1234' }, 'staging', sdk)).toBe('staging');
    const opciones = sdk.init.mock.calls[0][0];
    expect(opciones).toMatchObject({
      dsn: DSN,
      environment: 'staging',
      release: 'abc1234',
      defaultIntegrations: false,
      maxBreadcrumbs: 0,
      dataCollection: { userInfo: false, cookies: false, httpHeaders: false, httpBodies: [], urlQueryParams: false },
    });
    expect(opciones.tracesSampleRate).toBeUndefined();
  });

  it('reportarError manda el error a Sentry con el origen y el id de solicitud', () => {
    const sdk = sdkFalso();
    conectarSentry({ NODE_ENV: 'production', ERRORES_DSN: DSN, ERRORES_VERSION: undefined }, undefined, sdk);
    const err = new Error('falló');
    reportarError(err, { log: logMudo, origen: 'tienda', idSolicitud: 'id-1', extra: { ruta: '/catalogo' } });
    expect(sdk.captureException).toHaveBeenCalledWith(err, { tags: { origen: 'tienda', idSolicitud: 'id-1' }, extra: { ruta: '/catalogo' } });
  });

  it('cerrarSentry envía lo pendiente y desconecta', async () => {
    const sdk = sdkFalso();
    conectarSentry({ NODE_ENV: 'production', ERRORES_DSN: DSN, ERRORES_VERSION: undefined }, undefined, sdk);
    await cerrarSentry(1000);
    expect(sdk.close).toHaveBeenCalledWith(1000);
    reportarError(new Error('después'), { log: logMudo, origen: 'api' });
    expect(sdk.captureException).not.toHaveBeenCalled();
  });
});

describe('sin datos personales', () => {
  it('el texto pierde correos, RUT, teléfonos, tokens y claves', () => {
    const t = limpiarTextoSentry(
      'cliente ana.perez@correo.cl rut 12.345.678-K y 9876543-2 tel +56 9 8765 4321 ' +
        'mongodb+srv://usuario:clave@cluster.mongodb.net/motos360 /pedido/abc?t=secreto123 ' +
        'Bearer abc.def.ghi eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.firma APP_USR-1234567890-abcdef',
    );
    for (const dato of ['ana.perez', '12.345.678', '9876543', '8765', 'usuario:clave', 'secreto123', 'abc.def.ghi', 'eyJ', 'APP_USR-1234567890']) {
      expect(t).not.toContain(dato);
    }
    expect(t).toContain('[correo]');
    expect(t).toContain('[rut]');
    expect(t).toContain('/pedido/abc?t=[oculto]');
  });

  it('el evento pierde usuario, solicitud, migas, variables locales y claves privadas', () => {
    const evento = limpiarEvento({
      type: undefined,
      message: 'para juan@x.cl',
      user: { email: 'juan@x.cl', ip_address: '1.2.3.4' },
      request: { url: 'https://api.motos360.cl/v1/pedidos?t=x', data: { email: 'juan@x.cl' }, cookies: { s: '1' }, headers: { authorization: 'Bearer x' } },
      breadcrumbs: [{ message: 'juan@x.cl' }],
      server_name: 'srv123.hostinger',
      extra: { ruta: '/catalogo', rut: '11.111.111-1', correo: 'juan@x.cl', direccion: 'Calle 1', pedido: { items: [] }, anidado: { telefono: '+56912345678', nota: 'rut 11.111.111-1' } },
      tags: { origen: 'api' },
      exception: { values: [{ type: 'Error', value: 'E11000 dup key: { email: "juan@x.cl" }', stacktrace: { frames: [{ filename: 'a.js', vars: { cliente: { rut: '1-9' } } }] } }] },
    } as Sentry.ErrorEvent);
    expect(evento.user).toBeUndefined();
    expect(evento.request).toBeUndefined();
    expect(evento.breadcrumbs).toBeUndefined();
    expect(evento.server_name).toBeUndefined();
    expect(evento.message).toBe('para [correo]');
    expect(evento.extra).toEqual({ ruta: '/catalogo', rut: '[oculto]', correo: '[oculto]', direccion: '[oculto]', pedido: '[oculto]', anidado: { telefono: '[oculto]', nota: 'rut [rut]' } });
    expect(evento.tags).toEqual({ origen: 'api' });
    expect(evento.exception?.values?.[0].value).toBe('E11000 dup key: { email: "[correo]" }');
    expect(evento.exception?.values?.[0].stacktrace?.frames?.[0].vars).toBeUndefined();
  });

  it('con el SDK real, lo que sale hacia Sentry ya va limpio', async () => {
    const enviados: unknown[] = [];
    const transporte = () => ({
      send: async (sobre: unknown) => {
        enviados.push(sobre);
        return {};
      },
      flush: async () => true,
    });
    Sentry.initWithoutDefaultIntegrations({ ...opcionesSentry(DSN, 'production'), transport: transporte });
    Sentry.captureException(new Error('no se pudo avisar a maria@correo.cl (+56 9 1111 2222)'), {
      tags: { origen: 'api' },
      extra: { ruta: '/v1/pedidos', email: 'maria@correo.cl', cuerpo: { rut: '11.111.111-1' } },
    });
    await Sentry.flush(2000);
    await Sentry.close(2000);
    const texto = JSON.stringify(enviados);
    expect(enviados.length).toBeGreaterThan(0);
    expect(texto).not.toContain('maria@correo.cl');
    expect(texto).not.toContain('1111 2222');
    expect(texto).not.toContain('11.111.111');
    expect(texto).toContain('[correo]');
    expect(texto).toContain('"environment":"production"');
  });
});

describe('variables de entorno', () => {
  const base = { NODE_ENV: 'test', MONGODB_URI: 'mongodb://x', JWT_SECRET: 'p'.repeat(40) };

  it('ERRORES_DSN es opcional y vacío equivale a no tenerlo', () => {
    expect(leerEnv(base).ERRORES_DSN).toBeUndefined();
    expect(leerEnv({ ...base, ERRORES_DSN: '' }).ERRORES_DSN).toBeUndefined();
    expect(leerEnv({ ...base, ERRORES_DSN: DSN }).ERRORES_DSN).toBe(DSN);
  });

  it('un ERRORES_DSN que no es un DSN de Sentry no deja partir la API', () => {
    expect(() => leerEnv({ ...base, ERRORES_DSN: 'clave-suelta' })).toThrow(/ERRORES_DSN/);
    expect(() => leerEnv({ ...base, ERRORES_DSN: 'http://a@b/1' })).toThrow(/ERRORES_DSN/);
  });
});
