import { beforeAll, describe, expect, it } from 'vitest';
import nodemailer from 'nodemailer';
import supertest from 'supertest';
import { aplicarVariables, variablesDe, type Sitio } from '@motos360/shared';
import { crearApp } from '../src/app';
import { leerEnv } from '../src/config/env';
import { crearCartero } from '../src/lib/correo';
import { crearLogger } from '../src/lib/logger';
import { cargarCatalogoInicial, SITIO_SEMILLA } from '../src/seed/seed';
import { datosTienda } from '../src/modules/correos/tienda';
import { datosSitio } from '../src/modules/agentes/mcp.service';
import { SitioModel } from '../src/modules/sitio/sitio.model';
import { ORIGEN, admin, cliente } from './ayuda';

describe('contenido del sitio', () => {
  beforeAll(async () => {
    await cargarCatalogoInicial();
  });

  it('GET /v1/sitio entrega contacto, textos, buscador y legales', async () => {
    const r = await cliente().get('/v1/sitio').expect(200);
    const s = r.body.contenido as Sitio;
    expect(s).toEqual(SITIO_SEMILLA);
    expect(s.contacto.whatsapps.length).toBeGreaterThan(0);
    expect(s.buscador.find((m) => m.marca === 'Honda')?.modelos.length).toBeGreaterThan(0);
    expect(s.inicio.beneficios).toHaveLength(5);
  });

  it('los textos usan los datos del sitio entre llaves', () => {
    const v = variablesDe(SITIO_SEMILLA);
    expect(aplicarVariables('Despacho {{despacho}} · {{envioGratis}} · {{no-existe}}', v)).toBe(`Despacho ${SITIO_SEMILLA.cifras.despacho} · $${SITIO_SEMILLA.comercial.envioGratisMinimo.toLocaleString('es-CL')} · {{no-existe}}`);
  });

  it('el panel lo edita completo y la tienda ve el cambio al tiro', async () => {
    const c = await admin();
    const actual = (await c.get('/v1/admin/sitio').expect(200)).body.contenido as Sitio;
    const nuevo: Sitio = {
      ...actual,
      contacto: { ...actual.contacto, email: 'VENTAS@motos360.cl', whatsapps: [{ numero: '56911112222', texto: '+56 9 1111 2222' }] },
      comercial: { ...actual.comercial, envioGratisMinimo: 50000, anuncio: 'Envío gratis sobre {{envioGratis}}' },
      testimonios: [...actual.testimonios, { nombre: 'Luis T.', detalle: 'Taller · Temuco', texto: 'Muy buena atención <b>y rápido</b>.', producto: 'Kit de arrastre' }],
      marcas: [...actual.marcas, { nombre: 'Motul' }],
    };
    const r = await c.put('/v1/admin/sitio').send(nuevo).expect(200);
    expect(r.body.contenido.contacto.email).toBe('ventas@motos360.cl');
    expect(r.body.contenido.testimonios.at(-1).texto).toBe('Muy buena atención y rápido.');
    const pub = (await cliente().get('/v1/sitio').expect(200)).body.contenido as Sitio;
    expect(pub.comercial.envioGratisMinimo).toBe(50000);
    expect(pub.marcas.map((m) => m.nombre)).toContain('Motul');
    expect(await SitioModel.findById('principal').then((d) => d?.editadoPor)).toBe('dueno@motos360.cl');
  });

  it('valida lo que se guarda', async () => {
    const c = await admin();
    const actual = (await c.get('/v1/admin/sitio').expect(200)).body.contenido as Sitio;
    const malo = await c.put('/v1/admin/sitio').send({ ...actual, contacto: { ...actual.contacto, whatsapps: [{ numero: '+56 9 1111', texto: 'x' }] } }).expect(400);
    expect(Object.keys(malo.body.campos)[0]).toMatch(/^contacto\.whatsapps\.0\.numero$/);
    await c.put('/v1/admin/sitio').send({ ...actual, inicio: { ...actual.inicio, beneficios: actual.inicio.beneficios.slice(1) } }).expect(400);
    await c.put('/v1/admin/sitio').send({ ...actual, contacto: { ...actual.contacto, instagram: 'javascript:alert(1)' } }).expect(400);
    await c.put('/v1/admin/sitio').send({ ...actual, extra: 1 }).expect(400);
    await cliente().put('/v1/admin/sitio').send(actual).expect(401);
  });

  it('Google Analytics: el dueño pone el ID en el panel y la tienda lo recibe; uno mal escrito se rechaza', async () => {
    const c = await admin();
    expect((await cliente().get('/v1/sitio').expect(200)).body.contenido.analitica).toEqual({ ga4Id: '' });
    const actual = (await c.get('/v1/admin/sitio').expect(200)).body.contenido as Sitio;
    const guardar = (ga4Id: string) => c.put('/v1/admin/sitio').send({ ...actual, analitica: { ga4Id } });
    for (const malo of ['UA-12345-1', 'GTM-ABC123', 'G-', 'G-ABC123"><x']) await guardar(malo).expect(400);
    await guardar(' g-ab12cd34ef ').expect(200);
    expect((await cliente().get('/v1/sitio').expect(200)).body.contenido.analitica.ga4Id).toBe('G-AB12CD34EF');
    await guardar('').expect(200);
    expect((await cliente().get('/v1/sitio').expect(200)).body.contenido.analitica.ga4Id).toBe('');
  });

  it('el teléfono para llamar es opcional: vacío se guarda y no sale en ningún texto', async () => {
    expect(SITIO_SEMILLA.contacto).toMatchObject({ telefono: '', telefonoTexto: '' });
    expect(datosTienda(SITIO_SEMILLA).telefono).toBeUndefined();
    expect(datosSitio(SITIO_SEMILLA, { urlApi: 'http://api' } as Parameters<typeof datosSitio>[1]).contacto).not.toHaveProperty('telefono');
    const c = await admin();
    const actual = (await c.get('/v1/admin/sitio').expect(200)).body.contenido as Sitio;
    await c.put('/v1/admin/sitio').send({ ...actual, contacto: { ...actual.contacto, telefono: '+56 2 abc' } }).expect(400);
    await c.put('/v1/admin/sitio').send({ ...actual, contacto: { ...actual.contacto, telefono: '', telefonoTexto: '' } }).expect(200);
  });

  it('la carga inicial no pisa el contenido editado', async () => {
    await cargarCatalogoInicial();
    expect((await cliente().get('/v1/sitio').expect(200)).body.contenido.comercial.envioGratisMinimo).toBe(50000);
  });
});

describe('aviso por correo de solicitudes', () => {
  it('cada solicitud nueva le llega al dueño, con respuesta directa al cliente', async () => {
    const env = leerEnv({ NODE_ENV: 'test', MONGODB_URI: 'mongodb://x', JWT_SECRET: 'p'.repeat(40), CORS_ORIGINS: ORIGEN, AVISO_SOLICITUDES_A: 'dueno@motos360.cl, ventas@motos360.cl', SMTP_FROM: 'Motos 360 <avisos@motos360.cl>' });
    const enviados: { envelope: { to: string[] }; message: string }[] = [];
    const transporte = nodemailer.createTransport({ jsonTransport: true });
    const original = transporte.sendMail.bind(transporte);
    transporte.sendMail = (async (m: Parameters<typeof original>[0]) => {
      const info = await original(m);
      enviados.push(info as unknown as (typeof enviados)[number]);
      return info;
    }) as typeof transporte.sendMail;
    const log = crearLogger('silent', false);
    const app = crearApp({ env, log, factorLimites: 100, cartero: crearCartero(env, log, transporte) });
    const c = supertest.agent(app).set('Origin', ORIGEN).set('X-Motos360', '1');
    const r = await c.post('/v1/solicitudes/contacto').send({ nombre: 'Rosa Díaz', email: 'rosa@correo.cl', motivo: 'Garantía', mensaje: 'Mi batería no carga.' }).expect(201);
    await new Promise((ok) => setTimeout(ok, 100));
    expect(enviados).toHaveLength(1);
    const m = JSON.parse(enviados[0].message);
    expect(m.to).toEqual([{ address: 'dueno@motos360.cl', name: '' }, { address: 'ventas@motos360.cl', name: '' }]);
    expect(m.replyTo).toEqual([{ address: 'rosa@correo.cl', name: '' }]);
    expect(m.subject).toBe(`Nueva solicitud ${r.body.numero}: Contacto · Garantía`);
    expect(m.text).toContain('Mensaje: Mi batería no carga.');
    // Un bot (campo trampa) no genera aviso
    await c.post('/v1/solicitudes/contacto').send({ nombre: 'Bot', email: 'b@b.cl', mensaje: 'spam spam', sitioWeb: 'x' }).expect(201);
    await new Promise((ok) => setTimeout(ok, 50));
    expect(enviados).toHaveLength(1);
  });

  it('si el correo falla, la solicitud igual se guarda', async () => {
    const env = leerEnv({ NODE_ENV: 'test', MONGODB_URI: 'mongodb://x', JWT_SECRET: 'p'.repeat(40), CORS_ORIGINS: ORIGEN, AVISO_SOLICITUDES_A: 'dueno@motos360.cl' });
    const roto = nodemailer.createTransport({ jsonTransport: true });
    roto.sendMail = (async () => { throw new Error('SMTP caído'); }) as typeof roto.sendMail;
    const log = crearLogger('silent', false);
    const app = crearApp({ env, log, factorLimites: 100, cartero: crearCartero(env, log, roto) });
    await supertest(app).post('/v1/solicitudes/newsletter').set('Origin', ORIGEN).set('X-Motos360', '1').send({ email: 'otra@correo.cl' }).expect(201);
    await supertest(app).post('/v1/solicitudes/contacto').set('Origin', ORIGEN).set('X-Motos360', '1').send({ nombre: 'Ana', email: 'a@a.cl', mensaje: 'hola hola' }).expect(201);
  });

  it('sin SMTP configurado no intenta enviar', () => {
    const env = leerEnv({ NODE_ENV: 'test', MONGODB_URI: 'mongodb://x', JWT_SECRET: 'p'.repeat(40) });
    expect(crearCartero(env, crearLogger('silent', false)).activo).toBe(false);
    expect(() => leerEnv({ NODE_ENV: 'test', MONGODB_URI: 'mongodb://x', JWT_SECRET: 'p'.repeat(40), AVISO_SOLICITUDES_A: 'no-es-correo' })).toThrow(/AVISO_SOLICITUDES_A/);
  });
});
