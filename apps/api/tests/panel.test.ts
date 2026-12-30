import { beforeAll, describe, expect, it } from 'vitest';
import sharp from 'sharp';
import type { CatalogoPublico, ItemAdmin } from '@motos360/shared';
import { cargarCatalogoInicial, MOTOS_SEMILLA, PRODUCTOS_SEMILLA } from '../src/seed/seed';
import { crearOActualizarAdmin } from '../src/modules/auth/auth.service';
import { ADMIN, admin, app, cliente } from './ayuda';

const conOferta = PRODUCTOS_SEMILLA.find((p) => p.precioOferta)!;
const sinOferta = PRODUCTOS_SEMILLA.find((p) => !p.precioOferta && p.precio > 10000)!;
const moto = MOTOS_SEMILLA[0];

const publico = async () => (await cliente().get('/v1/catalogo').expect(200)).body as CatalogoPublico;

describe('sesión del panel', () => {
  beforeAll(async () => {
    await cargarCatalogoInicial();
  });

  it('sin usuarios, la sesión dice que el panel no está configurado', async () => {
    const r = await cliente().get('/v1/auth/sesion').expect(200);
    expect(r.body).toEqual({ autenticado: false, configurado: false });
  });

  it('entra con correo y clave, y la cookie es HttpOnly', async () => {
    await crearOActualizarAdmin(ADMIN.email, ADMIN.clave, 'Dueño');
    const c = cliente();
    await c.post('/v1/auth/login').send({ email: ADMIN.email, clave: 'otra-clave' }).expect(401);
    const r = await c.post('/v1/auth/login').send({ email: 'DUENO@motos360.cl ', clave: ADMIN.clave }).expect(200);
    const cookie = String(r.headers['set-cookie']);
    expect(cookie).toMatch(/m360_sesion=/);
    expect(cookie).toMatch(/HttpOnly/);
    expect(cookie).toMatch(/SameSite=Lax/);
    const s = await c.get('/v1/auth/sesion').expect(200);
    expect(s.body).toMatchObject({ autenticado: true, configurado: true, usuario: { email: ADMIN.email, nombre: 'Dueño' } });
    await c.post('/v1/auth/logout').expect(200);
    expect((await c.get('/v1/auth/sesion')).body.autenticado).toBe(false);
  });

  it('el mismo mensaje para correo inexistente y clave mala', async () => {
    const a = await cliente().post('/v1/auth/login').send({ email: 'nadie@x.cl', clave: 'abc' }).expect(401);
    const b = await cliente().post('/v1/auth/login').send({ email: ADMIN.email, clave: 'abc' }).expect(401);
    expect(a.body.error).toBe(b.body.error);
  });

  it('bloquea la cuenta 15 minutos después de 5 claves malas', async () => {
    await crearOActualizarAdmin('bloqueo@motos360.cl', 'clave-correcta-1');
    for (let i = 0; i < 5; i++) await cliente().post('/v1/auth/login').send({ email: 'bloqueo@motos360.cl', clave: 'mala' }).expect(401);
    const r = await cliente().post('/v1/auth/login').send({ email: 'bloqueo@motos360.cl', clave: 'clave-correcta-1' }).expect(429);
    expect(r.body.error).toMatch(/Espera 15 minutos/);
  });

  it('limita los intentos por IP', async () => {
    const a = app(1);
    let ultimo = 0;
    for (let i = 0; i < 11; i++) ultimo = (await cliente(a).post('/v1/auth/login').send({ email: 'x@x.cl', clave: 'x' })).status;
    expect(ultimo).toBe(429);
  });

  it('cambiar la clave cierra las sesiones abiertas', async () => {
    const c = await admin();
    await c.get('/v1/admin/items').expect(200);
    await crearOActualizarAdmin(ADMIN.email, 'clave-nueva-456789');
    await c.get('/v1/admin/items').expect(401);
    await crearOActualizarAdmin(ADMIN.email, ADMIN.clave);
  });

  it('el panel exige sesión, el encabezado propio y un origen permitido', async () => {
    await cliente().get('/v1/admin/items').expect(401);
    const c = await admin();
    const sinEncabezado = await c.put(`/v1/admin/items/producto/${sinOferta.id}`).set('X-Motos360', '').send({ precio: 1 }).expect(403);
    expect(sinEncabezado.body.error).toBe('Solicitud no permitida');
    const otroSitio = await c.put(`/v1/admin/items/producto/${sinOferta.id}`).set('Origin', 'https://malo.example').send({ precio: 1 }).expect(403);
    expect(otroSitio.body.error).toBe('Origen no permitido');
  });
});

describe('edición de productos y motos', () => {
  it('lista todo, con originales y estado de edición', async () => {
    const c = await admin();
    const items = (await c.get('/v1/admin/items').expect(200)).body as ItemAdmin[];
    expect(items).toHaveLength(PRODUCTOS_SEMILLA.length + MOTOS_SEMILLA.length);
    const i = items.find((x) => x.id === conOferta.id)!;
    expect(i).toMatchObject({ tipo: 'producto', grupo: expect.any(String), oculto: false, editado: false, precioOferta: conOferta.precioOferta, href: `/producto/${conOferta.id}` });
    expect(i.original.precioOferta).toBe(conOferta.precioOferta);
  });

  it('cambia título, precio, oferta y descripción, y la tienda lo ve al tiro', async () => {
    const c = await admin();
    const r = await c
      .put(`/v1/admin/items/producto/${sinOferta.id}`)
      .send({ nombre: '  Pastillas <b>nuevas</b>   de freno ', precio: 20000, precioOferta: 15000, descripcion: 'Descripción nueva' })
      .expect(200);
    expect(r.body).toMatchObject({ nombre: 'Pastillas nuevas de freno', precio: 20000, precioOferta: 15000, editado: true });
    const p = (await publico()).productos.find((x) => x.id === sinOferta.id)!;
    expect(p).toMatchObject({ nombre: 'Pastillas nuevas de freno', precio: 20000, precioOferta: 15000, descripcion: 'Descripción nueva' });
    // El SKU, la familia y la URL no cambian
    expect(p.categoria).toBe(sinOferta.categoria);
  });

  it('lo que no viene en la edición vuelve al original', async () => {
    const c = await admin();
    const r = await c.put(`/v1/admin/items/producto/${sinOferta.id}`).send({ precio: 19990 }).expect(200);
    expect(r.body).toMatchObject({ nombre: sinOferta.nombre, precio: 19990, descripcion: sinOferta.descripcion });
    expect(r.body.precioOferta).toBeUndefined();
  });

  it('quita la oferta con null y rechaza una oferta mayor que el precio', async () => {
    const c = await admin();
    const r = await c.put(`/v1/admin/items/producto/${conOferta.id}`).send({ precioOferta: null }).expect(200);
    expect(r.body.precioOferta).toBeUndefined();
    const mal = await c.put(`/v1/admin/items/producto/${conOferta.id}`).send({ precio: 1000, precioOferta: 1000 }).expect(400);
    expect(mal.body.campos.precioOferta).toMatch(/menor que el precio/);
    const sola = await c.put(`/v1/admin/items/producto/${conOferta.id}`).send({ precioOferta: conOferta.precio + 1 }).expect(400);
    expect(sola.body.error).toMatch(/menor que el precio/);
  });

  it('valida los datos y rechaza campos que no existen', async () => {
    const c = await admin();
    expect((await c.put(`/v1/admin/items/producto/${sinOferta.id}`).send({ nombre: 'ab' }).expect(400)).body.campos.nombre).toMatch(/entre 3 y 120/);
    expect((await c.put(`/v1/admin/items/producto/${sinOferta.id}`).send({ precio: 10.5 }).expect(400)).body.campos.precio).toMatch(/entero/);
    await c.put(`/v1/admin/items/producto/${sinOferta.id}`).send({ precio: -1 }).expect(400);
    await c.put(`/v1/admin/items/producto/${sinOferta.id}`).send({ sku: 'X' }).expect(400);
    await c.put(`/v1/admin/items/producto/${sinOferta.id}`).send({ foto: { grande: 'https://malo.example/x.jpg', chica: 'x' } }).expect(400);
    await c.put('/v1/admin/items/producto/no-existe').send({ precio: 1 }).expect(404);
    await c.put('/v1/admin/items/otra-cosa/x').send({}).expect(400);
  });

  it('ocultar saca el producto de la tienda y restaurar lo devuelve como era', async () => {
    const c = await admin();
    await c.put(`/v1/admin/items/producto/${sinOferta.id}`).send({ oculto: true, precio: 5000 }).expect(200);
    expect((await publico()).productos.find((x) => x.id === sinOferta.id)).toBeUndefined();
    const r = await c.post(`/v1/admin/items/producto/${sinOferta.id}/restaurar`).expect(200);
    expect(r.body).toMatchObject({ oculto: false, editado: false, precio: sinOferta.precio, nombre: sinOferta.nombre });
    expect((await publico()).productos.find((x) => x.id === sinOferta.id)).toEqual(sinOferta);
  });

  it('las motos cambian título y precio, pero no tienen oferta', async () => {
    const c = await admin();
    const r = await c.put(`/v1/admin/items/moto/${moto.id}`).send({ nombre: 'R250 edición especial', precio: 0 }).expect(200);
    expect(r.body).toMatchObject({ nombre: 'R250 edición especial', precio: 0, grupo: 'Motos' });
    expect((await publico()).motos.find((m) => m.id === moto.id)).toMatchObject({ nombre: 'R250 edición especial', precio: 0 });
    await c.put(`/v1/admin/items/moto/${moto.id}`).send({ precioOferta: 1000 }).expect(400);
    await c.post(`/v1/admin/items/moto/${moto.id}/restaurar`).expect(200);
  });

  it('volver a cargar el catálogo inicial no pisa lo editado', async () => {
    const c = await admin();
    await c.put(`/v1/admin/items/producto/${sinOferta.id}`).send({ precio: 12345 }).expect(200);
    await cargarCatalogoInicial();
    expect((await publico()).productos.find((x) => x.id === sinOferta.id)!.precio).toBe(12345);
    await c.post(`/v1/admin/items/producto/${sinOferta.id}/restaurar`).expect(200);
  });
});

describe('fotos', () => {
  const png = (w: number, h: number) => sharp({ create: { width: w, height: h, channels: 3, background: '#d41a23' } }).png().toBuffer();

  it('sube una foto, la guarda en dos tamaños y la usa en el producto y la moto', async () => {
    const c = await admin();
    const r = await c.post('/v1/admin/fotos').attach('foto', await png(2400, 1600), { filename: 'foto.png', contentType: 'image/png' }).expect(201);
    expect(r.body.grande).toMatch(/^\/v1\/fotos\/[a-f0-9]{24}\.webp$/);
    expect(r.body.chica).toMatch(/^\/v1\/fotos\/[a-f0-9]{24}-480\.webp$/);

    const g = await cliente().get(r.body.grande).expect(200);
    expect(g.headers['content-type']).toBe('image/webp');
    expect(g.headers['cache-control']).toMatch(/immutable/);
    expect(g.headers['cross-origin-resource-policy']).toBe('cross-origin');
    expect((await sharp(g.body).metadata()).width).toBe(1200);
    const ch = await cliente().get(r.body.chica).expect(200);
    expect((await sharp(ch.body).metadata()).width).toBe(480);

    await c.put(`/v1/admin/items/producto/${sinOferta.id}`).send({ foto: r.body }).expect(200);
    const p = (await publico()).productos.find((x) => x.id === sinOferta.id)!;
    expect(p).toMatchObject({ imagen: r.body.grande, imagenLg: r.body.grande, imagenSm: r.body.chica });

    await c.put(`/v1/admin/items/moto/${moto.id}`).send({ foto: r.body }).expect(200);
    const m = (await publico()).motos.find((x) => x.id === moto.id)!;
    expect(m.imagenPrincipal).toBe(r.body.grande);
    expect(m.imagenes[0]).toBe(r.body.grande);
    expect(m.imagenes.slice(1)).toEqual(moto.imagenes.slice(1));

    await c.post(`/v1/admin/items/producto/${sinOferta.id}/restaurar`).expect(200);
    await c.post(`/v1/admin/items/moto/${moto.id}/restaurar`).expect(200);
    expect((await publico()).motos.find((x) => x.id === moto.id)).toEqual(moto);
  });

  it('rechaza archivos que no son fotos, fotos chicas y sin sesión', async () => {
    const c = await admin();
    const txt = await c.post('/v1/admin/fotos').attach('foto', Buffer.from('<?php echo 1;'), { filename: 'x.jpg', contentType: 'image/jpeg' }).expect(400);
    expect(txt.body.error).toMatch(/Formato no válido/);
    const chica = await c.post('/v1/admin/fotos').attach('foto', await png(100, 100), { filename: 'x.png', contentType: 'image/png' }).expect(400);
    expect(chica.body.error).toMatch(/entre 200/);
    await c.post('/v1/admin/fotos').expect(400);
    await cliente().post('/v1/admin/fotos').attach('foto', await png(300, 300), 'x.png').expect(401);
    await cliente().get('/v1/fotos/../../etc/passwd').expect(404);
    await cliente().get('/v1/fotos/aaaaaaaaaaaaaaaaaaaaaaaa.webp').expect(404);
  });
});
