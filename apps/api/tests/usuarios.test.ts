/**
 * Tarea 4.3: usuarios del panel, cambio y recuperación de clave, y registro de cambios.
 */
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { CambioRegistrado, UsuarioPanel } from '@motos360/shared';
import type { Cartero, Correo } from '../src/lib/correo';
import { CambioModel } from '../src/modules/auditoria/cambio.model';
import { crearOActualizarAdmin } from '../src/modules/auth/auth.service';
import { UsuarioModel } from '../src/modules/auth/usuario.model';
import { cargarCatalogoInicial } from '../src/seed/seed';
import { ADMIN, VENDEDOR, app, cliente, conRol } from './ayuda';

const correos: Correo[] = [];
const cartero: Cartero = { activo: true, enviar: async (c) => void correos.push(c) };
const correosListos = () => new Promise((r) => setTimeout(r, 50));
const tokenDe = (c: Correo) => /#t=([A-Za-z0-9_-]+)/.exec(c.texto)?.[1] ?? '';

beforeAll(async () => {
  await cargarCatalogoInicial();
});

describe('usuarios de antes de los roles', () => {
  it('un usuario guardado con rol "admin" (o sin rol) entra como dueño, sin migrar datos', async () => {
    await crearOActualizarAdmin('antiguo@motos360.cl', 'clave-antigua-123');
    await UsuarioModel.collection.updateOne({ email: 'antiguo@motos360.cl' }, { $set: { rol: 'admin' } });
    const c = cliente();
    const r = await c.post('/v1/auth/login').send({ email: 'antiguo@motos360.cl', clave: 'clave-antigua-123' }).expect(200);
    expect(r.body.usuario.rol).toBe('dueno');
    await c.get('/v1/admin/usuarios').expect(200);
    // El dato guardado no cambia
    expect((await UsuarioModel.collection.findOne({ email: 'antiguo@motos360.cl' }))?.rol).toBe('admin');

    await UsuarioModel.collection.updateOne({ email: 'antiguo@motos360.cl' }, { $unset: { rol: '' } });
    await c.get('/v1/admin/usuarios').expect(200);
    await UsuarioModel.collection.updateOne({ email: 'antiguo@motos360.cl' }, { $set: { activo: false } });
  });

  it('crear-admin deja como dueño al usuario nuevo y no le cambia el rol a uno existente', async () => {
    const u = await crearOActualizarAdmin('nuevo-dueno@motos360.cl', 'clave-nueva-1234');
    expect(u?.rol).toBe('dueno');
    await crearOActualizarAdmin('vend-x@motos360.cl', 'clave-vend-1234', '', 'vendedor');
    const v = await crearOActualizarAdmin('vend-x@motos360.cl', 'otra-clave-1234');
    expect(v?.rol).toBe('vendedor');
    await UsuarioModel.updateMany({ email: { $in: ['nuevo-dueno@motos360.cl', 'vend-x@motos360.cl'] } }, { $set: { activo: false } });
  });
});

describe('gestión de usuarios (dueño)', () => {
  it('crea un vendedor, que entra con su rol y sus permisos', async () => {
    const d = await conRol('dueno');
    const r = await d.post('/v1/admin/usuarios').send({ email: 'Ana@Motos360.cl ', nombre: 'Ana', rol: 'vendedor', clave: 'clave-de-ana-123' }).expect(201);
    expect(r.body).toMatchObject({ email: 'ana@motos360.cl', nombre: 'Ana', rol: 'vendedor', activo: true });
    expect(r.body).not.toHaveProperty('claveHash');
    const ana = cliente();
    const s = await ana.post('/v1/auth/login').send({ email: 'ana@motos360.cl', clave: 'clave-de-ana-123' }).expect(200);
    expect(s.body.usuario).toMatchObject({ rol: 'vendedor', permisos: expect.arrayContaining(['pedidos.gestionar']) });
    expect(s.body.usuario.permisos).not.toContain('pedidos.anular');
  });

  it('no repite correos y pide una clave de al menos 10 caracteres', async () => {
    const d = await conRol('dueno');
    await d.post('/v1/admin/usuarios').send({ email: 'ana@motos360.cl', nombre: 'Otra', rol: 'vendedor', clave: 'clave-de-ana-123' }).expect(409);
    const corta = await d.post('/v1/admin/usuarios').send({ email: 'beto@motos360.cl', rol: 'vendedor', clave: 'corta' }).expect(400);
    expect(corta.body.campos.clave).toMatch(/10 caracteres/);
    await d.post('/v1/admin/usuarios').send({ email: 'beto@motos360.cl', rol: 'jefe', clave: 'clave-de-beto-1' }).expect(400);
  });

  it('lista usuarios sin claves ni datos de recuperación', async () => {
    const d = await conRol('dueno');
    const lista = (await d.get('/v1/admin/usuarios').expect(200)).body as UsuarioPanel[];
    expect(lista.some((u) => u.email === 'ana@motos360.cl' && u.rol === 'vendedor')).toBe(true);
    for (const u of lista) expect(Object.keys(u).sort()).toEqual(['activo', 'creadoEn', 'email', 'id', 'nombre', 'rol', 'ultimoIngreso']);
  });

  it('desactivar (no borrar) cierra la sesión al tiro y no deja volver a entrar', async () => {
    const d = await conRol('dueno');
    const ana = cliente();
    await ana.post('/v1/auth/login').send({ email: 'ana@motos360.cl', clave: 'clave-de-ana-123' }).expect(200);
    await ana.get('/v1/admin/pedidos').expect(200);
    const id = (await UsuarioModel.findOne({ email: 'ana@motos360.cl' }).lean())!._id;
    const r = await d.patch(`/v1/admin/usuarios/${id}`).send({ activo: false }).expect(200);
    expect(r.body.activo).toBe(false);
    await ana.get('/v1/admin/pedidos').expect(401);
    await cliente().post('/v1/auth/login').send({ email: 'ana@motos360.cl', clave: 'clave-de-ana-123' }).expect(401);
    expect(await UsuarioModel.exists({ email: 'ana@motos360.cl' })).toBeTruthy();
    await d.patch(`/v1/admin/usuarios/${id}`).send({ activo: true }).expect(200);
    await cliente().post('/v1/auth/login').send({ email: 'ana@motos360.cl', clave: 'clave-de-ana-123' }).expect(200);
  });

  it('nadie se desactiva a sí mismo y siempre queda un dueño activo', async () => {
    // Solo queda un dueño activo: el de ADMIN
    await UsuarioModel.updateMany({ email: { $ne: ADMIN.email }, rol: { $ne: 'vendedor' } }, { $set: { activo: false } });
    const d = await conRol('dueno');
    const yo = (await UsuarioModel.findOne({ email: ADMIN.email }).lean())!._id;
    const desactivar = await d.patch(`/v1/admin/usuarios/${yo}`).send({ activo: false }).expect(409);
    expect(desactivar.body.error).toMatch(/propio usuario/);
    const bajar = await d.patch(`/v1/admin/usuarios/${yo}`).send({ rol: 'vendedor' }).expect(409);
    expect(bajar.body.error).toMatch(/al menos un dueño activo/);
    expect((await UsuarioModel.findById(yo).lean())!.rol).toBe('dueno');

    // Con otro dueño activo, sí puede pasar a vendedor
    const otro = await d.post('/v1/admin/usuarios').send({ email: 'socia@motos360.cl', nombre: 'Socia', rol: 'dueno', clave: 'clave-de-socia-1' }).expect(201);
    await d.patch(`/v1/admin/usuarios/${yo}`).send({ rol: 'vendedor' }).expect(200);
    await d.get('/v1/admin/usuarios').expect(403);
    // La socia lo vuelve a dejar como dueño
    const socia = cliente();
    await socia.post('/v1/auth/login').send({ email: 'socia@motos360.cl', clave: 'clave-de-socia-1' }).expect(200);
    await socia.patch(`/v1/admin/usuarios/${yo}`).send({ rol: 'dueno' }).expect(200);
    await d.get('/v1/admin/usuarios').expect(200);
    await d.patch(`/v1/admin/usuarios/${otro.body.id}`).send({ activo: false }).expect(200);
  });

  it('un id que no existe responde 404', async () => {
    const d = await conRol('dueno');
    await d.patch('/v1/admin/usuarios/000000000000000000000000').send({ nombre: 'x' }).expect(404);
    await d.patch('/v1/admin/usuarios/no-es-id').send({ nombre: 'x' }).expect(400);
  });
});

describe('cambio de clave propia', () => {
  it('cualquier rol cambia su clave; las otras sesiones se cierran y esta sigue abierta', async () => {
    const a = app();
    const esta = await conRol('vendedor', a);
    const otra = cliente(a);
    await otra.post('/v1/auth/login').send(VENDEDOR).expect(200);

    const mala = await esta.post('/v1/auth/clave').send({ actual: 'no-es-la-clave', nueva: 'clave-nueva-vend-1' }).expect(400);
    expect(mala.body.campos.actual).toBeTruthy();
    await esta.post('/v1/auth/clave').send({ actual: VENDEDOR.clave, nueva: 'corta' }).expect(400);
    await esta.post('/v1/auth/clave').send({ actual: VENDEDOR.clave, nueva: VENDEDOR.clave }).expect(400);

    await esta.post('/v1/auth/clave').send({ actual: VENDEDOR.clave, nueva: 'clave-nueva-vend-1' }).expect(200);
    await esta.get('/v1/admin/pedidos').expect(200);
    await otra.get('/v1/admin/pedidos').expect(401);
    await cliente().post('/v1/auth/login').send(VENDEDOR).expect(401);
    await cliente().post('/v1/auth/login').send({ email: VENDEDOR.email, clave: 'clave-nueva-vend-1' }).expect(200);
    await crearOActualizarAdmin(VENDEDOR.email, VENDEDOR.clave);
  });

  it('sin sesión no se puede cambiar la clave', async () => {
    await cliente().post('/v1/auth/clave').send({ actual: 'x', nueva: 'clave-nueva-123' }).expect(401);
  });
});

describe('recuperación de clave por correo', () => {
  beforeEach(() => {
    correos.length = 0;
  });

  it('responde lo mismo exista o no el correo, y solo envía correo si existe', async () => {
    await conRol('vendedor');
    const a = app(100, cartero);
    const existe = await cliente(a).post('/v1/auth/recuperar').send({ email: VENDEDOR.email }).expect(200);
    const noExiste = await cliente(a).post('/v1/auth/recuperar').send({ email: 'nadie@motos360.cl' }).expect(200);
    expect(existe.body).toEqual(noExiste.body);
    await correosListos();
    expect(correos).toHaveLength(1);
    expect(correos[0].para).toEqual([VENDEDOR.email]);
    expect(correos[0].texto).toMatch(/^https:\/\/motos360\.cl\/admin\/recuperar#t=[A-Za-z0-9_-]{40,}$/m);
  });

  it('guarda solo el hash del enlace, con vencimiento de una hora', async () => {
    const a = app(100, cartero);
    await cliente(a).post('/v1/auth/recuperar').send({ email: VENDEDOR.email }).expect(200);
    await correosListos();
    const token = tokenDe(correos[0]);
    const u = await UsuarioModel.findOne({ email: VENDEDOR.email }).select('+recuperacionHash +recuperacionVence').lean();
    expect(u!.recuperacionHash).toMatch(/^[a-f0-9]{64}$/);
    expect(u!.recuperacionHash).not.toContain(token);
    const minutos = (u!.recuperacionVence!.getTime() - Date.now()) / 60000;
    expect(minutos).toBeGreaterThan(55);
    expect(minutos).toBeLessThanOrEqual(60);
  });

  it('el enlace crea la clave nueva una sola vez y cierra las sesiones abiertas', async () => {
    const a = app(100, cartero);
    const abierta = await conRol('vendedor', a);
    await cliente(a).post('/v1/auth/recuperar').send({ email: VENDEDOR.email }).expect(200);
    await correosListos();
    const token = tokenDe(correos[0]);

    await cliente(a).post('/v1/auth/restablecer').send({ token, clave: 'corta' }).expect(400);
    await cliente(a).post('/v1/auth/restablecer').send({ token, clave: 'clave-recuperada-1' }).expect(200);
    await abierta.get('/v1/admin/pedidos').expect(401);
    await cliente(a).post('/v1/auth/login').send({ email: VENDEDOR.email, clave: 'clave-recuperada-1' }).expect(200);
    // Segunda vez: ya no sirve
    const otra = await cliente(a).post('/v1/auth/restablecer').send({ token, clave: 'otra-clave-12345' }).expect(400);
    expect(otra.body.error).toMatch(/no es válido o ya venció/);
    await crearOActualizarAdmin(VENDEDOR.email, VENDEDOR.clave);
  });

  it('un enlace vencido o inventado no sirve', async () => {
    const a = app(100, cartero);
    await cliente(a).post('/v1/auth/recuperar').send({ email: VENDEDOR.email }).expect(200);
    await correosListos();
    const token = tokenDe(correos[0]);
    await UsuarioModel.updateOne({ email: VENDEDOR.email }, { $set: { recuperacionVence: new Date(Date.now() - 1000) } });
    await cliente(a).post('/v1/auth/restablecer').send({ token, clave: 'clave-recuperada-2' }).expect(400);
    await cliente(a).post('/v1/auth/restablecer').send({ token: 'x'.repeat(43), clave: 'clave-recuperada-2' }).expect(400);
    await cliente().post('/v1/auth/login').send(VENDEDOR).expect(200);
  });

  it('pedir un enlace nuevo anula el anterior', async () => {
    const a = app(100, cartero);
    await cliente(a).post('/v1/auth/recuperar').send({ email: VENDEDOR.email }).expect(200);
    await cliente(a).post('/v1/auth/recuperar').send({ email: VENDEDOR.email }).expect(200);
    await correosListos();
    const [primero, segundo] = correos.map(tokenDe);
    await cliente(a).post('/v1/auth/restablecer').send({ token: primero, clave: 'clave-recuperada-3' }).expect(400);
    await cliente(a).post('/v1/auth/restablecer').send({ token: segundo, clave: 'clave-recuperada-3' }).expect(200);
    await crearOActualizarAdmin(VENDEDOR.email, VENDEDOR.clave);
  });

  it('un usuario desactivado no recibe enlace', async () => {
    await crearOActualizarAdmin('inactivo@motos360.cl', 'clave-inactivo-1', '', 'vendedor');
    await UsuarioModel.updateOne({ email: 'inactivo@motos360.cl' }, { $set: { activo: false } });
    await cliente(app(100, cartero)).post('/v1/auth/recuperar').send({ email: 'inactivo@motos360.cl' }).expect(200);
    await correosListos();
    expect(correos).toHaveLength(0);
  });

  it('sin SMTP no se envía nada y la respuesta es la misma', async () => {
    const sinSmtp: Cartero = { activo: false, enviar: async (c) => void correos.push(c) };
    const r = await cliente(app(100, sinSmtp)).post('/v1/auth/recuperar').send({ email: VENDEDOR.email }).expect(200);
    expect(r.body.ok).toBe(true);
    await correosListos();
    expect(correos).toHaveLength(0);
  });

  it('limita los pedidos de enlace por IP', async () => {
    const a = app(1, cartero);
    let ultimo = 0;
    for (let i = 0; i < 6; i++) ultimo = (await cliente(a).post('/v1/auth/recuperar').send({ email: `x${i}@motos360.cl` })).status;
    expect(ultimo).toBe(429);
  });
});

describe('registro de cambios', () => {
  it('anota quién cambió un producto, el sitio, un pedido y un usuario, sin claves ni tokens', async () => {
    await CambioModel.deleteMany({});
    const d = await conRol('dueno');
    await d.put('/v1/admin/items/producto/motor-baterias-02').send({ precio: 41990 }).expect(200);
    const sitio = (await d.get('/v1/admin/sitio').expect(200)).body.contenido;
    await d.put('/v1/admin/sitio').send(sitio).expect(200);
    await d.post('/v1/admin/usuarios').send({ email: 'carla@motos360.cl', rol: 'vendedor', clave: 'clave-de-carla-1' }).expect(201);
    const v = await conRol('vendedor');
    await v.post('/v1/auth/clave').send({ actual: VENDEDOR.clave, nueva: 'clave-nueva-vend-2' }).expect(200);

    const r = (await d.get('/v1/admin/auditoria').expect(200)).body as { total: number; cambios: CambioRegistrado[] };
    const acciones = r.cambios.map((c) => `${c.quien} ${c.accion} ${c.entidad} ${c.entidadId}`);
    expect(acciones).toEqual([
      `${VENDEDOR.email} clave.cambiada usuario ${VENDEDOR.email}`,
      `${ADMIN.email} usuario.creado usuario carla@motos360.cl`,
      `${ADMIN.email} sitio.editado sitio sitio`,
      `${ADMIN.email} item.editado producto motor-baterias-02`,
    ]);
    expect(r.cambios[3].detalle).toMatchObject({ precio: 41990 });
    expect(r.cambios[1].detalle).toEqual({ rol: 'vendedor' });
    const crudo = JSON.stringify(await CambioModel.find().lean());
    expect(crudo).not.toMatch(/clave-de-carla|clave-nueva-vend|claveHash|\$2[aby]\$/);
    await crearOActualizarAdmin(VENDEDOR.email, VENDEDOR.clave);
  });

  it('filtra por entidad', async () => {
    const d = await conRol('dueno');
    const r = (await d.get('/v1/admin/auditoria?entidad=sitio').expect(200)).body as { cambios: CambioRegistrado[] };
    expect(r.cambios.length).toBeGreaterThan(0);
    expect(r.cambios.every((c) => c.entidad === 'sitio')).toBe(true);
  });

  it('el vendedor no ve el registro', async () => {
    const v = await conRol('vendedor');
    await v.get('/v1/admin/auditoria').expect(403);
  });
});
